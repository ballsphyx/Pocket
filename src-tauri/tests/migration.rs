//! Opening databases from before accounts existed (003 FR-017), from before balances could be changed
//! (004 FR-023), from before budgets (005 FR-036), from before loans (006 FR-040), and from before Sakura Mode
//! (007 FR-014).

mod common;

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::Duration;

use common::{TestApp, expense_input, look};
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

/// The second migration step, exactly as it was released.
const ACCOUNTS_SCHEMA: &str = "CREATE TABLE accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        name_key TEXT NOT NULL UNIQUE,
        account_type TEXT NOT NULL CHECK (account_type IN ('cash', 'eWallet', 'bank'))
    ) STRICT;
    INSERT INTO accounts (name, name_key, account_type)
        SELECT 'Cash', 'cash', 'cash' WHERE EXISTS (SELECT 1 FROM entries);

    CREATE TABLE new_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL CHECK (entry_type IN ('income', 'expense', 'transfer')),
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        account_id INTEGER NOT NULL REFERENCES accounts (id),
        to_account_id INTEGER REFERENCES accounts (id),
        category TEXT,
        note TEXT,
        occurred_at TEXT NOT NULL,
        CHECK (
            CASE entry_type
                WHEN 'transfer' THEN
                    to_account_id IS NOT NULL AND to_account_id <> account_id AND category IS NULL
                ELSE to_account_id IS NULL AND category IS NOT NULL
            END
        )
    ) STRICT;
    INSERT INTO new_entries
        (id, entry_type, amount_centavos, account_id, category, note, occurred_at)
        SELECT entries.id, entry_type, amount_centavos, accounts.id, category, note, occurred_at
        FROM entries CROSS JOIN accounts;

    DELETE FROM sqlite_sequence WHERE name = 'new_entries';
    INSERT INTO sqlite_sequence (name, seq)
        SELECT 'new_entries', seq FROM sqlite_sequence WHERE name = 'entries';
    DROP TABLE entries;
    ALTER TABLE new_entries RENAME TO entries;
    CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);
    PRAGMA user_version = 2;";

/// The third migration step, exactly as it was released.
const BALANCE_ADJUSTMENTS_SCHEMA: &str = "CREATE TABLE new_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL
            CHECK (entry_type IN ('income', 'expense', 'transfer', 'adjustment')),
        amount_centavos INTEGER NOT NULL,
        account_id INTEGER NOT NULL REFERENCES accounts (id),
        to_account_id INTEGER REFERENCES accounts (id),
        category TEXT,
        note TEXT,
        occurred_at TEXT NOT NULL,
        CHECK (
            CASE entry_type
                WHEN 'adjustment' THEN amount_centavos <> 0
                ELSE amount_centavos BETWEEN 1 AND 99999999999
            END
        ),
        CHECK (
            CASE entry_type
                WHEN 'transfer' THEN
                    to_account_id IS NOT NULL AND to_account_id <> account_id AND category IS NULL
                WHEN 'adjustment' THEN
                    to_account_id IS NULL AND category IS NULL AND note IS NULL
                ELSE to_account_id IS NULL AND category IS NOT NULL
            END
        )
    ) STRICT;
    INSERT INTO new_entries
        (id, entry_type, amount_centavos, account_id, to_account_id, category, note, occurred_at)
        SELECT id, entry_type, amount_centavos, account_id, to_account_id, category, note, occurred_at
        FROM entries;

    DELETE FROM sqlite_sequence WHERE name = 'new_entries';
    INSERT INTO sqlite_sequence (name, seq)
        SELECT 'new_entries', seq FROM sqlite_sequence WHERE name = 'entries';
    DROP TABLE entries;
    ALTER TABLE new_entries RENAME TO entries;
    CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);
    PRAGMA user_version = 3;";

/// The fourth migration step, exactly as it was released.
const BUDGETS_SCHEMA: &str = "CREATE TABLE budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL CHECK (start_date >= '1900-01-01'),
        end_date TEXT NOT NULL CHECK (end_date <= '9999-12-31'),
        expected_income_centavos INTEGER NOT NULL
            CHECK (expected_income_centavos BETWEEN 1 AND 99999999999),
        CHECK (start_date <= end_date)
    ) STRICT;

    CREATE TABLE planned_expenses (
        budget_id INTEGER NOT NULL REFERENCES budgets (id) ON DELETE CASCADE,
        category TEXT NOT NULL,
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        PRIMARY KEY (budget_id, category)
    ) STRICT, WITHOUT ROWID;
    PRAGMA user_version = 4;";

/// The fifth migration step, exactly as it was released.
const LOANS_SCHEMA: &str = "CREATE TABLE loans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL CHECK (kind IN ('installment', 'borrowed', 'lent')),
        name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 50),
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        account_id INTEGER REFERENCES accounts (id),
        loan_date TEXT CHECK (loan_date BETWEEN '1900-01-01' AND '9999-12-31'),
        payment_count INTEGER CHECK (payment_count BETWEEN 1 AND 3650),
        paid_before_count INTEGER NOT NULL,
        next_due_date TEXT CHECK (next_due_date BETWEEN '1900-01-01' AND '9999-12-31'),
        payment_interval TEXT
            CHECK (payment_interval IN ('daily', 'weekly', 'monthly', 'yearly')),
        CHECK ((payment_count IS NULL) = (payment_interval IS NULL)),
        CHECK (
            CASE kind
                WHEN 'installment' THEN
                    account_id IS NULL AND loan_date IS NULL
                    AND payment_count IS NOT NULL AND next_due_date IS NOT NULL
                    AND paid_before_count BETWEEN 0 AND payment_count - 1
                ELSE
                    account_id IS NOT NULL AND loan_date IS NOT NULL
                    AND next_due_date IS NULL AND paid_before_count = 0
                    AND (kind = 'borrowed' OR payment_count IS NULL)
            END
        )
    ) STRICT;

    CREATE TABLE planned_loans (
        budget_id INTEGER NOT NULL REFERENCES budgets (id) ON DELETE CASCADE,
        loan_id INTEGER NOT NULL,
        deleted_loan_label TEXT,
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        PRIMARY KEY (budget_id, loan_id)
    ) STRICT, WITHOUT ROWID;

    CREATE TABLE new_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL CHECK (
            entry_type IN (
                'income', 'expense', 'transfer', 'adjustment',
                'borrowing', 'lending', 'payment', 'repayment'
            )
        ),
        amount_centavos INTEGER NOT NULL,
        account_id INTEGER NOT NULL REFERENCES accounts (id),
        to_account_id INTEGER REFERENCES accounts (id),
        category TEXT,
        note TEXT,
        occurred_at TEXT NOT NULL,
        loan_id INTEGER REFERENCES loans (id) ON DELETE CASCADE,
        CHECK (
            CASE entry_type
                WHEN 'adjustment' THEN amount_centavos <> 0
                ELSE amount_centavos BETWEEN 1 AND 99999999999
            END
        ),
        CHECK (
            CASE
                WHEN entry_type = 'transfer' THEN
                    to_account_id IS NOT NULL AND to_account_id <> account_id AND category IS NULL
                    AND loan_id IS NULL
                WHEN entry_type = 'adjustment' THEN
                    to_account_id IS NULL AND category IS NULL AND note IS NULL AND loan_id IS NULL
                WHEN entry_type IN ('borrowing', 'lending', 'payment', 'repayment') THEN
                    to_account_id IS NULL AND category IS NULL AND note IS NULL
                    AND loan_id IS NOT NULL
                ELSE to_account_id IS NULL AND category IS NOT NULL AND loan_id IS NULL
            END
        )
    ) STRICT;
    INSERT INTO new_entries
        (id, entry_type, amount_centavos, account_id, to_account_id, category, note, occurred_at)
        SELECT id, entry_type, amount_centavos, account_id, to_account_id, category, note, occurred_at
        FROM entries;

    DELETE FROM sqlite_sequence WHERE name = 'new_entries';
    INSERT INTO sqlite_sequence (name, seq)
        SELECT 'new_entries', seq FROM sqlite_sequence WHERE name = 'entries';
    DROP TABLE entries;
    ALTER TABLE new_entries RENAME TO entries;
    CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);
    CREATE INDEX entries_of_loans ON entries (loan_id) WHERE loan_id IS NOT NULL;
    CREATE UNIQUE INDEX one_origin_of_each_loan ON entries (loan_id)
        WHERE entry_type IN ('borrowing', 'lending');
    PRAGMA user_version = 5;";

/// What the version before the light mode added.
const PREFERENCES_SCHEMA: &str = "
    CREATE TABLE preferences (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        theme TEXT NOT NULL CHECK (theme IN ('standard', 'sakura'))
    ) STRICT;
    PRAGMA user_version = 6;";

/// What `PRAGMA user_version` says after every step.
const LATEST_VERSION: i64 = 7;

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

/// Opens the database in a second process, and kills that after the given time.
fn open_and_stop(folder: &Path, running_time: Duration) {
    let mut process = Command::new(std::env::current_exe().unwrap())
        .args(["move_entries_until_stopped", "--exact", "--nocapture"])
        .env(FOLDER_VARIABLE, folder)
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    BufReader::new(process.stdout.take().unwrap())
        .lines()
        .find(|line| line.as_ref().unwrap().contains(REPORT))
        .expect("the second process must start")
        .unwrap();
    thread::sleep(running_time);
    process.kill().unwrap();
    process.wait().unwrap();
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
        open_and_stop(folder.path(), Duration::from_millis(5 * round));

        if read_version(folder.path()) == 1 {
            stopped_before_the_end += 1;
        }
        assert_all_in_cash(folder.path(), &before);
    }
    println!("stopped before the end in {stopped_before_the_end} of {ROUNDS} rounds");
    assert!(stopped_before_the_end > 0, "no round stopped it early");
}

/// Every row with all of its values, as text. Of an entry, these are the values it had before loans.
fn read_rows(folder: &Path, table: &str) -> Vec<Vec<String>> {
    let columns = match table {
        "entries" => {
            "id, entry_type, amount_centavos, account_id, to_account_id, category, note, occurred_at"
        }
        _ => "*",
    };
    let connection = connect(folder);
    let mut statement = connection
        .prepare(&format!("SELECT {columns} FROM {table} ORDER BY 1, 2"))
        .unwrap();
    let column_count = statement.column_count();
    statement
        .query_map([], |row| {
            (0..column_count)
                .map(|column| Ok(format!("{:?}", row.get_ref(column)?)))
                .collect()
        })
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap()
}

/// Creates a database as the version before balances could be changed left it, with three accounts and rows
/// of every kind.
fn create_database_with_accounts(folder: &Path, row_count: i64) {
    let mut connection = connect(folder);
    connection.execute_batch(OLD_SCHEMA).unwrap();
    connection.execute_batch(ACCOUNTS_SCHEMA).unwrap();
    let transaction = connection.transaction().unwrap();
    for name in ["Wallet", "GCash", "BPI"] {
        transaction
            .execute(
                "INSERT INTO accounts (name, name_key, account_type) VALUES (?1, ?2, 'bank')",
                params![name, name.to_lowercase()],
            )
            .unwrap();
    }
    for number in 0..row_count {
        let account_id = number % 3 + 1;
        let (entry_type, to_account_id, category) = match number % 4 {
            0 => ("income", None, Some("salary")),
            1 | 2 => ("expense", None, Some("food")),
            _ => ("transfer", Some((number + 1) % 3 + 1), None),
        };
        transaction
            .execute(
                "INSERT INTO entries
                     (entry_type, amount_centavos, account_id, to_account_id, category, note, occurred_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    entry_type,
                    number * 7 + 1,
                    account_id,
                    to_account_id,
                    category,
                    (number % 2 == 0).then(|| format!("Rice\nFish 🐟 {number}")),
                    format!("2026-11-{:02}T{:02}:00", number % 28 + 1, number % 24),
                ],
            )
            .unwrap();
    }
    transaction.commit().unwrap();
}

/// Creates a database as the version before budgets left it, which also has balance adjustments.
fn create_database_with_adjustments(folder: &Path, row_count: i64) {
    create_database_with_accounts(folder, row_count);
    let mut connection = connect(folder);
    connection
        .execute_batch(BALANCE_ADJUSTMENTS_SCHEMA)
        .unwrap();
    let transaction = connection.transaction().unwrap();
    for number in (0..row_count).step_by(5) {
        transaction
            .execute(
                "INSERT INTO entries (entry_type, amount_centavos, account_id, occurred_at)
                 VALUES ('adjustment', ?1, ?2, '2026-11-30T12:00')",
                params![(number + 1) * (number % 2 * 2 - 1), number % 3 + 1],
            )
            .unwrap();
    }
    transaction.commit().unwrap();
}

/// The balance of each account, worked out from its rows.
fn add_up_balances(folder: &Path) -> Vec<i64> {
    let connection = connect(folder);
    (1..=3)
        .map(|account_id| {
            connection
                .query_row(
                    "SELECT COALESCE(SUM(
                         CASE
                             WHEN entry_type IN ('income', 'adjustment') OR to_account_id = ?1
                                 THEN amount_centavos
                             ELSE -amount_centavos
                         END
                     ), 0)
                     FROM entries WHERE account_id = ?1 OR to_account_id = ?1",
                    [account_id],
                    |row| row.get(0),
                )
                .unwrap()
        })
        .collect()
}

fn read_version(folder: &Path) -> i64 {
    connect(folder)
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .unwrap()
}

/// Opens the database with the app, and checks that this changed no row, account, or balance.
fn assert_opens_unchanged(folder: &Path, entries: &[Vec<String>], accounts: &[Vec<String>]) {
    let expected_balances = add_up_balances(folder);

    let overview = TestApp::open(folder).get_overview(100);

    assert_eq!(read_version(folder), LATEST_VERSION);
    assert_eq!(overview["loans"], json!([]));
    assert!(read_rows(folder, "entries") == entries, "a row has changed");
    assert_eq!(read_rows(folder, "accounts"), accounts);
    let balances: Vec<i64> = overview["accounts"]
        .as_array()
        .unwrap()
        .iter()
        .map(|account| account["balanceCentavos"].as_i64().unwrap())
        .collect();
    assert_eq!(balances, expected_balances);
}

#[test]
fn a_database_with_accounts_is_unchanged_when_balance_adjustments_become_possible() {
    for row_count in [0, 1, 10_000] {
        let folder = TempDir::new().unwrap();
        create_database_with_accounts(folder.path(), row_count);
        let entries = read_rows(folder.path(), "entries");
        let accounts = read_rows(folder.path(), "accounts");
        assert_eq!(entries.len() as i64, row_count);

        assert_opens_unchanged(folder.path(), &entries, &accounts);
        assert_opens_unchanged(folder.path(), &entries, &accounts);
    }
}

#[test]
fn an_id_from_before_balance_adjustments_is_not_used_again() {
    for kept in [1, 0] {
        let folder = TempDir::new().unwrap();
        create_database_with_accounts(folder.path(), 3);
        connect(folder.path())
            .execute("DELETE FROM entries WHERE id > ?1", [kept])
            .unwrap();
        let app = TestApp::open(folder.path());

        let entry = app
            .create_entry(expense_input(json!({
                "entryType": "income", "category": "salary",
            })))
            .unwrap();

        assert_eq!(read_version(folder.path()), LATEST_VERSION);
        assert_eq!(entry["id"], 4, "with {kept} rows left");
    }
}

#[test]
fn a_failure_to_allow_balance_adjustments_changes_nothing_and_can_be_tried_again() {
    let folder = TempDir::new().unwrap();
    create_database_with_accounts(folder.path(), 5);
    connect(folder.path())
        .execute_batch("CREATE TABLE new_entries (in_the_way TEXT)")
        .unwrap();
    let entries = read_rows(folder.path(), "entries");
    let accounts = read_rows(folder.path(), "accounts");
    let app = TestApp::open(folder.path());

    for error in [
        get_overview_error(&app),
        app.create_account("Maya", "eWallet").unwrap_err(),
        app.create_entry(expense_input(json!({}))).unwrap_err(),
        app.delete_entry(&json!(1)).unwrap_err(),
    ] {
        assert_eq!(error["kind"], "storage", "{error}");
    }
    assert_eq!(read_version(folder.path()), 2);
    assert_eq!(read_rows(folder.path(), "entries"), entries);
    assert_eq!(read_rows(folder.path(), "accounts"), accounts);

    connect(folder.path())
        .execute_batch("DROP TABLE new_entries")
        .unwrap();
    app.get_overview(1);
    assert_opens_unchanged(folder.path(), &entries, &accounts);
}

#[test]
fn rows_are_unchanged_when_the_app_is_stopped_while_allowing_balance_adjustments() {
    let original = TempDir::new().unwrap();
    create_database_with_accounts(original.path(), 10_000);
    let entries = read_rows(original.path(), "entries");
    let accounts = read_rows(original.path(), "accounts");

    let stopped_before_the_end = (0..ROUNDS)
        .filter(|round| {
            let folder = TempDir::new().unwrap();
            fs::copy(database_file(original.path()), database_file(folder.path())).unwrap();
            open_and_stop(folder.path(), Duration::from_millis(5 * round));

            let version = read_version(folder.path());
            assert_opens_unchanged(folder.path(), &entries, &accounts);
            version == 2
        })
        .count();
    println!("stopped before the end in {stopped_before_the_end} of {ROUNDS} rounds");
    assert!(stopped_before_the_end > 0, "no round stopped it early");
}

#[test]
fn a_database_from_before_budgets_is_unchanged_and_has_none() {
    for row_count in [0, 1, 10_000] {
        let folder = TempDir::new().unwrap();
        create_database_with_adjustments(folder.path(), row_count);
        let entries = read_rows(folder.path(), "entries");
        let accounts = read_rows(folder.path(), "accounts");
        assert_eq!(entries.len() as i64, row_count + (row_count + 4) / 5);

        assert_opens_unchanged(folder.path(), &entries, &accounts);
        assert_opens_unchanged(folder.path(), &entries, &accounts);
    }
}

#[test]
fn a_failure_to_allow_budgets_changes_nothing_and_can_be_tried_again() {
    let folder = TempDir::new().unwrap();
    create_database_with_adjustments(folder.path(), 5);
    connect(folder.path())
        .execute_batch("CREATE TABLE budgets (in_the_way TEXT)")
        .unwrap();
    let entries = read_rows(folder.path(), "entries");
    let accounts = read_rows(folder.path(), "accounts");
    let app = TestApp::open(folder.path());

    for error in [
        get_overview_error(&app),
        app.create_account("Maya", "eWallet").unwrap_err(),
        app.create_entry(expense_input(json!({}))).unwrap_err(),
        app.delete_entry(&json!(1)).unwrap_err(),
    ] {
        assert_eq!(error["kind"], "storage", "{error}");
    }
    assert_eq!(read_version(folder.path()), 3);
    assert_eq!(read_rows(folder.path(), "entries"), entries);
    assert_eq!(read_rows(folder.path(), "accounts"), accounts);

    connect(folder.path())
        .execute_batch("DROP TABLE budgets")
        .unwrap();
    app.get_overview(1);
    assert_opens_unchanged(folder.path(), &entries, &accounts);
}

#[test]
fn rows_are_unchanged_when_the_app_is_stopped_while_allowing_budgets() {
    let original = TempDir::new().unwrap();
    create_database_with_adjustments(original.path(), 10_000);
    let entries = read_rows(original.path(), "entries");
    let accounts = read_rows(original.path(), "accounts");

    // This step is so short that the app is stopped after smaller steps of time than before
    let stopped_before_the_end = (0..ROUNDS)
        .filter(|round| {
            let folder = TempDir::new().unwrap();
            fs::copy(database_file(original.path()), database_file(folder.path())).unwrap();
            open_and_stop(folder.path(), Duration::from_micros(700 * round));

            let version = read_version(folder.path());
            assert_opens_unchanged(folder.path(), &entries, &accounts);
            version == 3
        })
        .count();
    println!("stopped before the end in {stopped_before_the_end} of {ROUNDS} rounds");
    assert!(stopped_before_the_end > 0, "no round stopped it early");
}

/// Creates a database as the version before loans left it, which also has budgets.
fn create_database_with_budgets(folder: &Path, row_count: i64) {
    create_database_with_adjustments(folder, row_count);
    connect(folder)
        .execute_batch(&format!(
            "{BUDGETS_SCHEMA}
             INSERT INTO budgets (name, start_date, end_date, expected_income_centavos) VALUES
                 ('November', '2026-11-01', '2026-11-30', 2000000),
                 ('Everything', '1900-01-01', '9999-12-31', 99999999999);
             INSERT INTO planned_expenses (budget_id, category, amount_centavos) VALUES
                 (1, 'food', 600000), (1, 'transport', 200000), (2, 'other', 1);"
        ))
        .unwrap();
}

/// 006 SC-008
#[test]
fn a_database_from_before_loans_is_unchanged_and_has_none() {
    for row_count in [0, 1, 10_000] {
        let folder = TempDir::new().unwrap();
        create_database_with_budgets(folder.path(), row_count);
        let [entries, accounts, budgets, planned_expenses] =
            ["entries", "accounts", "budgets", "planned_expenses"]
                .map(|table| read_rows(folder.path(), table));
        assert_eq!(entries.len() as i64, row_count + (row_count + 4) / 5);
        let spent_centavos: i64 = connect(folder.path())
            .query_row(
                "SELECT COALESCE(SUM(amount_centavos), 0) FROM entries WHERE entry_type = 'expense'",
                [],
                |row| row.get(0),
            )
            .unwrap();

        for _ in 0..2 {
            assert_opens_unchanged(folder.path(), &entries, &accounts);
            assert_eq!(read_rows(folder.path(), "budgets"), budgets);
            assert_eq!(
                read_rows(folder.path(), "planned_expenses"),
                planned_expenses
            );
            let overview = TestApp::open(folder.path()).get_overview(1);
            let shown = overview["budgets"].as_array().unwrap();
            assert_eq!(shown.len(), 2);
            for budget in shown {
                assert_eq!(budget["spentCentavos"], spent_centavos, "{budget}");
            }
        }
    }
}

#[test]
fn an_id_from_before_loans_is_not_used_again() {
    for kept in [1, 0] {
        let folder = TempDir::new().unwrap();
        create_database_with_budgets(folder.path(), 3);
        connect(folder.path())
            .execute("DELETE FROM entries WHERE id > ?1", [kept])
            .unwrap();

        let entry = TestApp::open(folder.path())
            .create_entry(expense_input(json!({
                "entryType": "income", "category": "salary",
            })))
            .unwrap();

        // Three entries and one adjustment were there before
        assert_eq!(entry["id"], 5, "with {kept} rows left");
    }
}

#[test]
fn a_failure_to_allow_loans_changes_nothing_and_can_be_tried_again() {
    for table in ["loans", "new_entries", "planned_loans"] {
        let folder = TempDir::new().unwrap();
        create_database_with_budgets(folder.path(), 5);
        connect(folder.path())
            .execute_batch(&format!("CREATE TABLE {table} (in_the_way TEXT)"))
            .unwrap();
        let entries = read_rows(folder.path(), "entries");
        let accounts = read_rows(folder.path(), "accounts");
        let budgets = read_rows(folder.path(), "budgets");
        let app = TestApp::open(folder.path());

        for error in [
            get_overview_error(&app),
            app.create_account("Maya", "eWallet").unwrap_err(),
            app.create_entry(expense_input(json!({}))).unwrap_err(),
            app.delete_entry(&json!(1)).unwrap_err(),
            app.delete_budget(&json!(1)).unwrap_err(),
        ] {
            assert_eq!(error["kind"], "storage", "{error}");
        }
        assert_eq!(read_version(folder.path()), 4);
        assert_eq!(read_rows(folder.path(), "entries"), entries);
        assert_eq!(read_rows(folder.path(), "accounts"), accounts);
        assert_eq!(read_rows(folder.path(), "budgets"), budgets);

        connect(folder.path())
            .execute_batch(&format!("DROP TABLE {table}"))
            .unwrap();
        app.get_overview(1);
        assert_opens_unchanged(folder.path(), &entries, &accounts);
        assert_eq!(read_rows(folder.path(), "budgets"), budgets);
    }
}

#[test]
fn rows_are_unchanged_when_the_app_is_stopped_while_allowing_loans() {
    let original = TempDir::new().unwrap();
    create_database_with_budgets(original.path(), 10_000);
    let [entries, accounts, budgets] =
        ["entries", "accounts", "budgets"].map(|table| read_rows(original.path(), table));

    let stopped_before_the_end = (0..ROUNDS)
        .filter(|round| {
            let folder = TempDir::new().unwrap();
            fs::copy(database_file(original.path()), database_file(folder.path())).unwrap();
            open_and_stop(folder.path(), Duration::from_millis(5 * round));

            let version = read_version(folder.path());
            assert_opens_unchanged(folder.path(), &entries, &accounts);
            assert_eq!(read_rows(folder.path(), "budgets"), budgets);
            version == 4
        })
        .count();
    println!("stopped before the end in {stopped_before_the_end} of {ROUNDS} rounds");
    assert!(stopped_before_the_end > 0, "no round stopped it early");
}

/// Creates a database as the version before Sakura Mode left it, with a payment of its only loan.
fn create_database_with_loans(folder: &Path, row_count: i64) {
    create_database_with_budgets(folder, row_count);
    connect(folder)
        .execute_batch(&format!(
            "{LOANS_SCHEMA}
             INSERT INTO loans
                 (kind, name, amount_centavos, payment_count, paid_before_count, next_due_date,
                  payment_interval)
                 VALUES ('installment', 'Home Credit', 150000, 12, 3, '2027-01-15', 'monthly');
             INSERT INTO entries (entry_type, amount_centavos, account_id, occurred_at, loan_id)
                 SELECT 'payment', 150000, id, '2026-12-24T18:30', 1 FROM accounts LIMIT 1;
             INSERT INTO planned_loans (budget_id, loan_id, amount_centavos) VALUES (2, 1, 150000);"
        ))
        .unwrap();
}

/// Every table that existed before Sakura Mode.
const TABLES_WITH_LOANS: [&str; 6] = [
    "entries",
    "accounts",
    "budgets",
    "planned_expenses",
    "loans",
    "planned_loans",
];

fn read_tables_with_loans(folder: &Path) -> [Vec<Vec<String>>; 6] {
    TABLES_WITH_LOANS.map(|table| read_rows(folder, table))
}

#[test]
fn a_database_from_before_sakura_mode_is_unchanged_and_has_the_standard_theme() {
    for row_count in [0, 1, 10_000] {
        let folder = TempDir::new().unwrap();
        create_database_with_loans(folder.path(), row_count);
        let tables = read_tables_with_loans(folder.path());

        for _ in 0..2 {
            let app = TestApp::open(folder.path());
            assert_eq!(app.get_look(), Ok(look("dark", "standard")));
            let overview = app.get_overview(100);

            assert_eq!(read_version(folder.path()), LATEST_VERSION);
            assert!(
                read_tables_with_loans(folder.path()) == tables,
                "a row has changed"
            );
            assert_eq!(overview["loans"][0]["name"], "Home Credit");
            assert_eq!(read_rows(folder.path(), "preferences").len(), 0);
        }
    }
}

#[test]
fn a_failure_to_allow_sakura_mode_changes_nothing_and_can_be_tried_again() {
    let folder = TempDir::new().unwrap();
    create_database_with_loans(folder.path(), 5);
    connect(folder.path())
        .execute_batch("CREATE TABLE preferences (in_the_way TEXT)")
        .unwrap();
    let tables = read_tables_with_loans(folder.path());
    let app = TestApp::open(folder.path());

    for error in [
        app.get_look().unwrap_err(),
        app.set_look("dark", "sakura").unwrap_err(),
        get_overview_error(&app),
    ] {
        assert_eq!(error["kind"], "storage", "{error}");
    }
    assert_eq!(read_version(folder.path()), 5);
    assert_eq!(read_tables_with_loans(folder.path()), tables);

    connect(folder.path())
        .execute_batch("DROP TABLE preferences")
        .unwrap();
    assert_eq!(app.set_look("dark", "sakura"), Ok(json!(null)));
    assert_eq!(app.get_look(), Ok(look("dark", "sakura")));
    assert_eq!(read_tables_with_loans(folder.path()), tables);
}

/// Creates a database as the version before the light mode left it.
fn create_database_with_theme(folder: &Path, row_count: i64, theme: Option<&str>) {
    create_database_with_loans(folder, row_count);
    let connection = connect(folder);
    connection.execute_batch(PREFERENCES_SCHEMA).unwrap();
    if let Some(theme) = theme {
        connection
            .execute(
                "INSERT INTO preferences (id, theme) VALUES (1, ?1)",
                [theme],
            )
            .unwrap();
    }
}

#[test]
fn a_database_from_before_the_light_mode_is_dark_and_keeps_its_theme() {
    for (row_count, theme) in [
        (0, None),
        (10_000, None),
        (5, Some("standard")),
        (10_000, Some("sakura")),
    ] {
        let folder = TempDir::new().unwrap();
        create_database_with_theme(folder.path(), row_count, theme);
        let tables = read_tables_with_loans(folder.path());

        for _ in 0..2 {
            let app = TestApp::open(folder.path());
            assert_eq!(
                app.get_look(),
                Ok(look("dark", theme.unwrap_or("standard")))
            );
            assert_eq!(read_version(folder.path()), LATEST_VERSION);
            assert!(
                read_tables_with_loans(folder.path()) == tables,
                "a row has changed"
            );
            assert_eq!(
                read_rows(folder.path(), "preferences").len(),
                usize::from(theme.is_some())
            );
        }
    }
}

#[test]
fn a_failure_to_allow_the_light_mode_changes_nothing_and_can_be_tried_again() {
    let folder = TempDir::new().unwrap();
    create_database_with_theme(folder.path(), 5, Some("sakura"));
    connect(folder.path())
        .execute_batch("ALTER TABLE preferences ADD COLUMN mode TEXT")
        .unwrap();
    let tables = read_tables_with_loans(folder.path());
    let app = TestApp::open(folder.path());

    for error in [
        app.get_look().unwrap_err(),
        app.set_look("light", "sakura").unwrap_err(),
        get_overview_error(&app),
    ] {
        assert_eq!(error["kind"], "storage", "{error}");
    }
    assert_eq!(read_version(folder.path()), 6);
    assert_eq!(read_tables_with_loans(folder.path()), tables);

    connect(folder.path())
        .execute_batch("ALTER TABLE preferences DROP COLUMN mode")
        .unwrap();
    assert_eq!(app.get_look(), Ok(look("dark", "sakura")));
    assert_eq!(app.set_look("light", "sakura"), Ok(json!(null)));
    assert_eq!(app.get_look(), Ok(look("light", "sakura")));
    assert_eq!(read_tables_with_loans(folder.path()), tables);
}
