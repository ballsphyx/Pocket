//! Stops the app in the middle of changes (001 FR-012, 005 FR-032).
//!
//! The test starts itself again as a second process, which makes one change after another and
//! reports each finished one. Killing that process at different moments must leave the entries as
//! they were after its last reported change, or after the one it was making.

mod common;

use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;
use std::time::Duration;

use common::{
    ACCOUNT_ID, TestApp, budget_input, expense_input, insert_account, insert_income, write_balance,
};
use rusqlite::Connection;
use serde_json::{Value, json};
use tempfile::TempDir;

const FOLDER_VARIABLE: &str = "POCKET_INTERRUPTION_TEST_FOLDER";
/// Which of `Changes` the second process has to make.
const CHANGES_VARIABLE: &str = "POCKET_INTERRUPTION_TEST_CHANGES";
const REPORT: &str = "finished change ";
const ROUNDS: u64 = 12;
/// The account that is added after the one with `ACCOUNT_ID`.
const OTHER_ACCOUNT_ID: i64 = ACCOUNT_ID + 1;
/// What both accounts start with, which is more than all changes together can take.
const START_CENTAVOS: i64 = 99_999_999_999;

/// What the second process changes, by the name it is told.
#[derive(Clone, Copy)]
enum Changes {
    EntriesAndTransfers,
    Accounts,
    Balances,
    NewBudgets,
    EditedBudget,
}

impl Changes {
    fn key(self) -> &'static str {
        match self {
            Self::EntriesAndTransfers => "entries",
            Self::Accounts => "accounts",
            Self::Balances => "balances",
            Self::NewBudgets => "newBudgets",
            Self::EditedBudget => "editedBudget",
        }
    }
}

/// The input for the entry or transfer that is changed, where every value depends on the version.
fn input_for(version: u64) -> Value {
    let is_even = version.is_multiple_of(2);
    let (entry_type, category) = match (is_transfer(version), is_even) {
        (true, _) => ("transfer", None),
        (false, true) => ("income", Some("salary")),
        (false, false) => ("expense", Some("food")),
    };
    let (account_id, other_account_id) = if is_even {
        (ACCOUNT_ID, OTHER_ACCOUNT_ID)
    } else {
        (OTHER_ACCOUNT_ID, ACCOUNT_ID)
    };
    expense_input(json!({
        "entryType": entry_type,
        "amount": format!("{}", version + 1),
        "category": category,
        "accountId": account_id,
        "toAccountId": is_transfer(version).then_some(other_account_id),
        "note": format!("Version {version}"),
        "date": "2026-12-01",
        "time": format!("{:02}:{:02}", version / 60 % 24, version % 60),
    }))
}

/// Entries and transfers take turns, with three changes each.
fn is_transfer(change: u64) -> bool {
    change / 3 % 2 == 1
}

/// Makes the numbered change. Every three changes create an entry or transfer, edit it, and delete it.
fn make_change(app: &TestApp, number: u64) {
    match number % 3 {
        0 => {
            app.create_entry(input_for(number)).unwrap();
        }
        1 => {
            let id = &app.list_entries(1, "id")[0];
            app.update_entry(id, input_for(number)).unwrap();
        }
        _ => {
            let id = &app.list_entries(1, "id")[0];
            app.delete_entry(id).unwrap();
        }
    }
}

/// What the list shows after a number of finished changes, without the ID.
fn expected_entries(finished_changes: u64) -> Vec<Value> {
    if finished_changes.is_multiple_of(3) {
        return Vec::new();
    }
    let version = finished_changes - 1;
    let input = input_for(version);
    vec![json!({
        "entryType": input["entryType"],
        "amountCentavos": (version + 1) * 100,
        "category": input["category"],
        "accountId": input["accountId"],
        "toAccountId": input["toAccountId"],
        "note": input["note"],
        "occurredAt": format!(
            "{}T{}",
            input["date"].as_str().unwrap(),
            input["time"].as_str().unwrap()
        ),
    })]
}

/// The balances that these entries and transfers give the two accounts, with what they started with.
fn add_up_balances(entries: &[Value]) -> [i64; 2] {
    [ACCOUNT_ID, OTHER_ACCOUNT_ID].map(|account_id| {
        let changes: i64 = entries
            .iter()
            .map(|entry| {
                let centavos = entry["amountCentavos"].as_i64().unwrap();
                let comes_from_here = entry["accountId"] == account_id;
                match entry["entryType"].as_str().unwrap() {
                    "income" if comes_from_here => centavos,
                    "expense" | "transfer" if comes_from_here => -centavos,
                    "transfer" => centavos,
                    _ => 0,
                }
            })
            .sum();
        START_CENTAVOS + changes
    })
}

/// Makes the numbered change to a third account. Every three changes add it, edit it, and delete it.
fn change_account(app: &TestApp, number: u64) {
    let name = format!("Account {number}");
    let find_id = || app.get_overview(1)["accounts"][2]["id"].clone();
    match number % 3 {
        0 => app.create_account(&name, "bank").unwrap(),
        1 => app.update_account(&find_id(), &name, "cash").unwrap(),
        _ => app.delete_account(&find_id()).unwrap(),
    };
}

/// The name and type of the third account after a number of finished changes, if it is there then.
fn expected_account(finished_changes: u64) -> Option<(String, &'static str)> {
    let name = |change: u64| format!("Account {change}");
    match finished_changes % 3 {
        0 => None,
        1 => Some((name(finished_changes - 1), "bank")),
        _ => Some((name(finished_changes - 1), "cash")),
    }
}

/// Changes the name, type, and balance of the second account at once.
fn change_name_type_and_balance(app: &TestApp, number: u64) {
    let (name, account_type, centavos) = expected_name_type_and_balance(number + 1);
    let shown_centavos = app.read_account_balance(OTHER_ACCOUNT_ID);
    app.edit_account(
        &json!(OTHER_ACCOUNT_ID),
        &name,
        account_type,
        &write_balance(centavos),
        shown_centavos,
    )
    .unwrap();
}

/// What the second account has after a number of finished changes. The balance goes up and down.
fn expected_name_type_and_balance(finished_changes: u64) -> (String, &'static str, i64) {
    if finished_changes == 0 {
        return ("GCash".to_owned(), "eWallet", 0);
    }
    let is_even = finished_changes.is_multiple_of(2);
    let centavos = i64::try_from(finished_changes).unwrap() * 100;
    (
        format!("Account {finished_changes}"),
        if is_even { "cash" } else { "bank" },
        if is_even {
            centavos
        } else {
            5_000_000 - centavos
        },
    )
}

const EXPENSE_CATEGORIES: [&str; 9] = [
    "food",
    "transport",
    "housing",
    "utilities",
    "health",
    "shopping",
    "entertainment",
    "education",
    "other",
];

/// The input for a budget that plans every category, where every value depends on the version.
fn budget_input_for(version: u64) -> Value {
    let amount = |position: usize| format!("{}.{position:02}", version + 1);
    let planned: Vec<Value> = EXPENSE_CATEGORIES
        .iter()
        .enumerate()
        .map(|(position, category)| json!({ "category": category, "amount": amount(position) }))
        .collect();
    budget_input(json!({
        "name": format!("Version {version}"),
        "expectedIncome": amount(10),
        "plannedExpenses": planned,
    }))
}

fn add_budget(app: &TestApp, number: u64) {
    app.create_budget(budget_input_for(number)).unwrap();
}

/// Replaces every value of the only budget, which starts with version 0.
fn edit_budget(app: &TestApp, number: u64) {
    let id = &app.get_overview(1)["budgets"][0]["id"];
    app.update_budget(id, budget_input_for(number + 1)).unwrap();
}

/// Checks that a budget has every value of one version, with all of its planned expenses.
fn is_version(budget: &Value, version: u64) -> bool {
    let centavos = |position: usize| i64::try_from(version + 1).unwrap() * 100 + position as i64;
    let planned: Vec<Value> = EXPENSE_CATEGORIES
        .iter()
        .enumerate()
        .map(|(position, category)| json!([category, centavos(position)]))
        .collect();
    let found: Vec<Value> = budget["plannedExpenses"]
        .as_array()
        .unwrap()
        .iter()
        .map(|planned| json!([planned["category"], planned["plannedCentavos"]]))
        .collect();
    budget["name"] == format!("Version {version}")
        && budget["expectedIncomeCentavos"] == centavos(10)
        && found == planned
}

/// Runs in the second process until that is killed. Does nothing in a normal test run.
#[test]
fn make_changes_until_stopped() {
    let Some(folder) = std::env::var_os(FOLDER_VARIABLE) else {
        return;
    };
    let folder = Path::new(&folder);
    let app = TestApp::open_with_account(folder);
    assert_eq!(insert_account(folder, "GCash", "eWallet"), OTHER_ACCOUNT_ID);
    let make_change = match std::env::var(CHANGES_VARIABLE).unwrap().as_str() {
        "accounts" => change_account,
        "balances" => change_name_type_and_balance,
        "newBudgets" => add_budget,
        "editedBudget" => {
            app.create_budget(budget_input_for(0)).unwrap();
            edit_budget
        }
        _ => {
            for account_id in [ACCOUNT_ID, OTHER_ACCOUNT_ID] {
                insert_income(folder, account_id, START_CENTAVOS);
            }
            make_change
        }
    };
    let mut finished_changes = 0;
    loop {
        make_change(&app, finished_changes);
        finished_changes += 1;
        // Written directly, because the test runner holds back what `println!` writes
        writeln!(std::io::stdout(), "{REPORT}{finished_changes}").unwrap();
    }
}

/// Lets a second process make changes for a while, kills it, and returns its last finished change.
fn make_changes_and_stop(folder: &Path, running_time: Duration, changes: Changes) -> u64 {
    let mut process = Command::new(std::env::current_exe().unwrap())
        .args(["make_changes_until_stopped", "--exact", "--nocapture"])
        .env(FOLDER_VARIABLE, folder)
        .env(CHANGES_VARIABLE, changes.key())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut lines = BufReader::new(process.stdout.take().unwrap()).lines();

    let read_report = |line: String| line.split_once(REPORT)?.1.parse::<u64>().ok();
    let mut finished_changes = lines
        .by_ref()
        .find_map(|line| read_report(line.unwrap()))
        .expect("the second process must finish a change");
    thread::sleep(running_time);
    process.kill().unwrap();
    process.wait().unwrap();

    // Reading on after the kill finds every change that was reported before it
    for number in lines.map_while(Result::ok).filter_map(read_report) {
        finished_changes = number;
    }
    finished_changes
}

fn running_time(round: u64) -> Duration {
    Duration::from_micros(7_300 * round)
}

#[test]
fn a_change_is_fully_applied_or_not_applied_when_the_app_is_stopped() {
    for round in 0..ROUNDS {
        let folder = TempDir::new().unwrap();
        let finished = make_changes_and_stop(
            folder.path(),
            running_time(round),
            Changes::EntriesAndTransfers,
        );

        let app = TestApp::open(folder.path());
        let mut overview = app.get_overview(100);
        let entries = overview["entries"].as_array_mut().unwrap();
        for entry in entries.iter_mut() {
            entry.as_object_mut().unwrap().remove("id");
        }
        // The last two are what the accounts started with
        let started_with = entries.split_off(entries.len() - 2);
        assert!(
            started_with
                .iter()
                .all(|entry| entry["amountCentavos"] == START_CENTAVOS)
        );

        let possible = [expected_entries(finished), expected_entries(finished + 1)];
        println!("stopped after {finished} changes");
        assert!(
            possible.contains(&*entries),
            "after {finished} changes the entries were {entries:?}"
        );

        // A transfer that is there counts for both accounts, and one that is not counts for neither
        let balances = [ACCOUNT_ID, OTHER_ACCOUNT_ID].map(|id| app.read_account_balance(id));
        assert_eq!(balances, add_up_balances(entries));

        // The app must also still work
        app.create_entry(expense_input(json!({}))).unwrap();
    }
}

#[test]
fn a_change_to_an_account_is_fully_applied_or_not_applied_when_the_app_is_stopped() {
    let mut most_changes = 0;
    for round in 0..ROUNDS {
        let folder = TempDir::new().unwrap();
        let finished = make_changes_and_stop(folder.path(), running_time(round), Changes::Accounts);

        most_changes = most_changes.max(finished);

        let app = TestApp::open(folder.path());
        let accounts = app.get_overview(1)["accounts"].clone();
        let accounts = accounts.as_array().unwrap();
        let third = accounts.get(2).map(|account| {
            let text = |field: &str| account[field].as_str().unwrap().to_owned();
            (text("name"), text("accountType"))
        });

        println!("stopped after {finished} changes to accounts");
        let possible = [expected_account(finished), expected_account(finished + 1)]
            .map(|account| account.map(|(name, account_type)| (name, account_type.to_owned())));
        assert!(
            possible.contains(&third),
            "after {finished} changes the third account was {third:?}"
        );
        assert!((2..=3).contains(&accounts.len()));

        // The app must also still work
        app.create_account("Another", "cash").unwrap();
    }
    assert!(
        most_changes >= 3,
        "the app never got as far as editing and deleting an account"
    );
}

/// 004 FR-006
#[test]
fn a_name_type_and_balance_change_together_or_not_at_all_when_the_app_is_stopped() {
    for round in 0..ROUNDS {
        let folder = TempDir::new().unwrap();
        let finished = make_changes_and_stop(folder.path(), running_time(round), Changes::Balances);

        let app = TestApp::open(folder.path());
        let account = app.get_overview(1)["accounts"][1].clone();
        let adjustment_count: u32 = Connection::open(folder.path().join("pocket.db"))
            .unwrap()
            .query_row("SELECT COUNT(*) FROM entries", [], |row| row.get(0))
            .unwrap();

        println!("stopped after {finished} changed balances");
        let possible = [finished, finished + 1].map(|changes| {
            let (name, account_type, centavos) = expected_name_type_and_balance(changes);
            (json!([name, account_type, centavos]), changes)
        });
        let found = json!([
            account["name"],
            account["accountType"],
            account["balanceCentavos"]
        ]);
        // Every change adds one adjustment
        assert!(
            possible.contains(&(found.clone(), adjustment_count.into())),
            "after {finished} changes the account was {found} with {adjustment_count} adjustments"
        );
    }
}

/// 005 FR-032
#[test]
fn a_new_budget_has_all_planned_expenses_or_is_not_there_when_the_app_is_stopped() {
    for round in 0..ROUNDS {
        let folder = TempDir::new().unwrap();
        let finished =
            make_changes_and_stop(folder.path(), running_time(round), Changes::NewBudgets);

        let app = TestApp::open(folder.path());
        let overview = app.get_overview(1);
        let budgets = overview["budgets"].as_array().unwrap();

        println!("stopped after {finished} new budgets");
        let count = budgets.len() as u64;
        assert!(
            [finished, finished + 1].contains(&count),
            "after {finished} new budgets there were {count}"
        );
        // Last added first, because they all have the same dates
        for (budget, version) in budgets.iter().zip((0..count).rev()) {
            assert!(is_version(budget, version), "version {version}: {budget}");
        }

        // The app must also still work
        app.create_budget(budget_input(json!({}))).unwrap();
    }
}

/// 005 FR-032
#[test]
fn an_edited_budget_is_fully_new_or_fully_old_when_the_app_is_stopped() {
    for round in 0..ROUNDS {
        let folder = TempDir::new().unwrap();
        let finished =
            make_changes_and_stop(folder.path(), running_time(round), Changes::EditedBudget);

        let app = TestApp::open(folder.path());
        let overview = app.get_overview(1);
        let budgets = overview["budgets"].as_array().unwrap();

        println!("stopped after {finished} edits of a budget");
        assert_eq!(budgets.len(), 1);
        assert!(
            [finished, finished + 1]
                .iter()
                .any(|version| is_version(&budgets[0], *version)),
            "after {finished} edits the budget was {}",
            budgets[0]
        );

        // The app must also still work
        app.delete_budget(&budgets[0]["id"]).unwrap();
    }
}
