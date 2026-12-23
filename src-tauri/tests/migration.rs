//! Opening databases from before accounts existed (FR-017).

mod common;

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::Duration;

use common::{TestApp, expense_input};
use rusqlite::{Connection, params};
use serde_json::{Value, json};
use tempfile::TempDir;

/// The first migration step, exactly as it was released.
const OLD_SCHEMA: &str = "CREATE TABLE entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL CHECK (entry_type IN ('income', 'expense')),
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        category TEXT NOT NULL,
        note TEXT,
        occurred_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);
    PRAGMA user_version = 1;";

const FOLDER_VARIABLE: &str = "POCKET_MIGRATION_TEST_FOLDER";
const REPORT: &str = "about to move the entries";
const ROUNDS: u64 = 12;

#[derive(Debug, Clone, PartialEq)]
struct StoredEntry {
    id: i64,
    entry_type: String,
    amount_centavos: i64,
    category: String,
    note: Option<String>,
    occurred_at: String,
}

fn database_file(folder: &Path) -> PathBuf {
    folder.join("pocket.db")
}

fn connect(folder: &Path) -> Connection {
    Connection::open(database_file(folder)).unwrap()
}

/// Creates a database as the version before accounts left it, with entries of many kinds.
fn create_old_database(folder: &Path, entry_count: i64) {
    let mut connection = connect(folder);
    connection.execute_batch(OLD_SCHEMA).unwrap();
    let transaction = connection.transaction().unwrap();
    for number in 0..entry_count {
        let (entry_type, category) = if number % 3 == 0 {
            ("income", "salary")
        } else {
            ("expense", "food")
        };
        let note = (number % 2 == 0).then(|| format!("Rice\nFish 🐟 {number}"));
        transaction
            .execute(
                "INSERT INTO entries (entry_type, amount_centavos, category, note, occurred_at)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![
                    entry_type,
                    number * 7 + 1,
                    category,
                    note,
                    format!(
                        "2026-11-{:02}T{:02}:{:02}",
                        number % 28 + 1,
                        number % 24,
                        number % 60
                    ),
                ],
            )
            .unwrap();
    }
    transaction.commit().unwrap();
}

/// Every entry with the values it had before accounts existed.
fn read_entries(folder: &Path) -> Vec<StoredEntry> {
    connect(folder)
        .prepare(
            "SELECT id, entry_type, amount_centavos, category, note, occurred_at
             FROM entries ORDER BY id",
        )
        .unwrap()
        .query_map([], |row| {
            Ok(StoredEntry {
                id: row.get(0)?,
                entry_type: row.get(1)?,
                amount_centavos: row.get(2)?,
                category: row.get(3)?,
                note: row.get(4)?,
                occurred_at: row.get(5)?,
            })
        })
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap()
}

fn sum_up(entries: &[StoredEntry]) -> i64 {
    entries
        .iter()
        .map(|entry| match entry.entry_type.as_str() {
            "income" => entry.amount_centavos,
            _ => -entry.amount_centavos,
        })
        .sum()
}

/// Checks that one account "Cash" holds all of these entries, unchanged.
fn assert_all_in_cash(folder: &Path, entries: &[StoredEntry]) {
    let overview = TestApp::open(folder).get_overview(100);

    let accounts = overview["accounts"].as_array().unwrap();
    assert_eq!(accounts.len(), 1, "{accounts:?}");
    assert_eq!(accounts[0]["name"], "Cash");
    assert_eq!(accounts[0]["accountType"], "cash");
    assert_eq!(accounts[0]["balanceCentavos"], sum_up(entries));
    assert_eq!(overview["balanceCentavos"], sum_up(entries));

    assert!(read_entries(folder) == entries, "the entries have changed");
    let in_cash: i64 = connect(folder)
        .query_row(
            "SELECT COUNT(*) FROM entries WHERE account_id = ?1",
            [accounts[0]["id"].as_i64().unwrap()],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(in_cash, entries.len() as i64);
}

fn get_overview_error(app: &TestApp) -> Value {
    app.call("get_overview", json!({ "limit": 100 }))
        .unwrap_err()
}

#[test]
fn existing_entries_are_moved_into_cash_unchanged() {
    for entry_count in [1, 10_000] {
        let folder = TempDir::new().unwrap();
        create_old_database(folder.path(), entry_count);
        let before = read_entries(folder.path());
        assert_eq!(before.len() as i64, entry_count);

        assert_all_in_cash(folder.path(), &before);
        // Opening it again must not do it again
        assert_all_in_cash(folder.path(), &before);
    }
}

#[test]
fn without_entries_there_is_no_account() {
    let folder = TempDir::new().unwrap();
    create_old_database(folder.path(), 0);

    let overview = TestApp::open(folder.path()).get_overview(100);

    assert_eq!(overview["accounts"], json!([]));
    assert_eq!(overview["balanceCentavos"], 0);
}

#[test]
fn an_id_that_was_deleted_before_is_not_used_again() {
    // With one entry left, and with none
    for kept in [1, 0] {
        let folder = TempDir::new().unwrap();
        create_old_database(folder.path(), 3);
        connect(folder.path())
            .execute("DELETE FROM entries WHERE id > ?1", [kept])
            .unwrap();

        let app = TestApp::open(folder.path());
        app.get_overview(1);
        let account_id = if kept == 0 {
            common::insert_account(folder.path(), "Wallet", "cash")
        } else {
            1
        };
        let entry = app
            .create_entry(expense_input(json!({
                "entryType": "income", "category": "salary", "accountId": account_id,
            })))
            .unwrap();

        assert_eq!(entry["id"], 4, "with {kept} entries left");
    }
}

#[test]
fn cash_does_not_come_back_after_it_is_renamed_or_deleted() {
    let folder = TempDir::new().unwrap();
    create_old_database(folder.path(), 2);
    TestApp::open(folder.path()).get_overview(1);

    connect(folder.path())
        .execute(
            "UPDATE accounts SET name = 'Wallet', name_key = 'wallet'",
            [],
        )
        .unwrap();
    let renamed = TestApp::open(folder.path()).get_overview(100);
    assert_eq!(renamed["accounts"].as_array().unwrap().len(), 1);
    assert_eq!(renamed["accounts"][0]["name"], "Wallet");

    connect(folder.path())
        .execute_batch("DELETE FROM entries; DELETE FROM accounts;")
        .unwrap();
    let deleted = TestApp::open(folder.path()).get_overview(100);
    assert_eq!(deleted["accounts"], json!([]));
}

#[test]
fn a_failure_changes_nothing_and_trying_again_works_once_the_cause_is_gone() {
    let folder = TempDir::new().unwrap();
    create_old_database(folder.path(), 5);
    connect(folder.path())
        .execute_batch("CREATE TABLE accounts (in_the_way TEXT)")
        .unwrap();
    let before = read_entries(folder.path());
    let app = TestApp::open(folder.path());

    for error in [
        get_overview_error(&app),
        app.create_entry(expense_input(json!({}))).unwrap_err(),
        app.update_entry(&json!(1), expense_input(json!({})))
            .unwrap_err(),
        app.delete_entry(&json!(1)).unwrap_err(),
    ] {
        assert_eq!(error["kind"], "storage", "{error}");
    }
    assert_eq!(read_entries(folder.path()), before);

    connect(folder.path())
        .execute_batch("DROP TABLE accounts")
        .unwrap();
    // The app that failed before can go on
    assert_eq!(
        app.get_overview(100)["accounts"].as_array().unwrap().len(),
        1
    );
    assert_all_in_cash(folder.path(), &before);
}

#[test]
fn a_database_from_a_newer_version_is_refused_and_left_unchanged() {
    let folder = TempDir::new().unwrap();
    create_old_database(folder.path(), 2);
    connect(folder.path())
        .execute_batch("PRAGMA user_version = 99")
        .unwrap();
    let before = fs::read(database_file(folder.path())).unwrap();

    let error = get_overview_error(&TestApp::open(folder.path()));

    assert_eq!(error["kind"], "storage");
    assert_eq!(fs::read(database_file(folder.path())).unwrap(), before);
}

/// Runs in the second process until that is killed. Does nothing in a normal test run.
#[test]
fn move_entries_until_stopped() {
    let Some(folder) = std::env::var_os(FOLDER_VARIABLE) else {
        return;
    };
    let app = TestApp::open(Path::new(&folder));
    // Written directly, because the test runner holds back what `println!` writes
    writeln!(std::io::stdout(), "{REPORT}").unwrap();
    app.get_overview(1);
    loop {
        thread::sleep(Duration::from_secs(1));
    }
}

#[test]
fn entries_are_unchanged_when_the_app_is_stopped_while_moving_them() {
    let original = TempDir::new().unwrap();
    create_old_database(original.path(), 10_000);
    let before = read_entries(original.path());

    let mut stopped_before_the_end = 0;
    for round in 0..ROUNDS {
        let folder = TempDir::new().unwrap();
        fs::copy(database_file(original.path()), database_file(folder.path())).unwrap();
        let mut process = Command::new(std::env::current_exe().unwrap())
            .args(["move_entries_until_stopped", "--exact", "--nocapture"])
            .env(FOLDER_VARIABLE, folder.path())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        BufReader::new(process.stdout.take().unwrap())
            .lines()
            .find(|line| line.as_ref().unwrap().contains(REPORT))
            .expect("the second process must start")
            .unwrap();
        thread::sleep(Duration::from_millis(5 * round));
        process.kill().unwrap();
        process.wait().unwrap();

        let version: i64 = connect(folder.path())
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        if version == 1 {
            stopped_before_the_end += 1;
        }
        assert_all_in_cash(folder.path(), &before);
    }
    println!("stopped before the end in {stopped_before_the_end} of {ROUNDS} rounds");
    assert!(stopped_before_the_end > 0, "no round stopped it early");
}
