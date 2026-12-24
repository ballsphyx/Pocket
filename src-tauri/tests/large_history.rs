//! Speed with 10,000 entries, 1,000 transfers, 20 accounts, and 100 budgets (003 SC-007, 005 SC-006).

mod common;

use std::path::Path;
use std::time::{Duration, Instant};

use common::{
    ACCOUNT_ID, TestApp, budget_input, expense_input, insert_account, insert_budget,
    insert_expenses, insert_income,
};
use rusqlite::{Connection, params};
use serde_json::{Value, json};
use tempfile::TempDir;

const ENTRY_COUNT: i64 = 10_000;
const TRANSFER_COUNT: i64 = 1_000;
const ACCOUNT_COUNT: usize = 20;
const BUDGET_COUNT: usize = 100;
/// The transfers are all from the first of these accounts to the second.
const FROM: i64 = 2;
const TO: i64 = 3;
/// What the accounts that money is taken from start with, which is more than that.
const START_CENTAVOS: i64 = 2_000_000;
const TIME_LIMIT: Duration = Duration::from_secs(1);

/// Every transfer is ₱1.00, and older than all other entries.
fn insert_transfers(data_folder: &Path) {
    Connection::open(data_folder.join("pocket.db"))
        .unwrap()
        .execute(
            "WITH RECURSIVE numbers (number) AS (
                 SELECT 1 UNION ALL SELECT number + 1 FROM numbers WHERE number < ?1
             )
             INSERT INTO entries (entry_type, amount_centavos, account_id, to_account_id, occurred_at)
             SELECT 'transfer', 100, ?2, ?3, '2026-10-01T08:00' FROM numbers",
            params![TRANSFER_COUNT, FROM, TO],
        )
        .unwrap();
}

/// The balances of the first three accounts in an overview.
fn first_balances(overview: &Value) -> [i64; 3] {
    [0, 1, 2].map(|index| {
        overview["accounts"][index]["balanceCentavos"]
            .as_i64()
            .unwrap()
    })
}

/// Changes something and reads the screen's data again, which together must stay within the limit.
fn change_and_refresh<T>(
    app: &TestApp,
    name: &str,
    change: impl FnOnce() -> Result<T, Value>,
) -> (T, Value) {
    let start = Instant::now();
    let changed = change().unwrap();
    let overview = app.get_overview(100);
    let elapsed = start.elapsed();

    println!("{name}: {elapsed:?}");
    assert!(elapsed < TIME_LIMIT, "{name} took {elapsed:?}");
    (changed, overview)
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

fn assert_every_budget_spent(overview: &Value, centavos: i64) {
    let budgets = overview["budgets"].as_array().unwrap();
    assert_eq!(budgets.len(), BUDGET_COUNT);
    for budget in budgets {
        assert_eq!(budget["spentCentavos"], centavos);
        assert_eq!(budget["plannedExpenses"].as_array().unwrap().len(), 9);
    }
}

#[test]
fn each_change_is_shown_within_a_second() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    for number in 2..=ACCOUNT_COUNT {
        insert_account(folder.path(), &format!("Account {number}"), "bank");
    }
    for account_id in [ACCOUNT_ID, FROM] {
        insert_income(folder.path(), account_id, START_CENTAVOS);
    }
    insert_transfers(folder.path());
    insert_expenses(
        folder.path(),
        (0..ENTRY_COUNT).map(|index| {
            let (day, hour, minute) = (index % 28 + 1, index % 24, index % 60);
            (100, format!("2026-11-{day:02}T{hour:02}:{minute:02}"))
        }),
    );
    let total = 2 * START_CENTAVOS - ENTRY_COUNT * 100;
    // The slowest case: every budget includes every entry and plans every category
    let planned = EXPENSE_CATEGORIES.map(|category| (category, START_CENTAVOS));
    for _ in 0..BUDGET_COUNT {
        insert_budget(
            folder.path(),
            ("1900-01-01", "9999-12-31"),
            START_CENTAVOS,
            &planned,
        );
    }
    let spent = ENTRY_COUNT * 100;

    let (entry, overview) = change_and_refresh(&app, "save", || {
        app.create_entry(expense_input(json!({ "amount": "5" })))
    });
    assert_eq!(overview["entries"][0], entry);
    assert_eq!(overview["entries"].as_array().unwrap().len(), 100);
    assert_eq!(overview["recentlyAdded"][0], entry);
    assert_eq!(overview["recentlyAdded"].as_array().unwrap().len(), 10);
    assert_eq!(overview["balanceCentavos"], total - 500);
    assert_every_budget_spent(&overview, spent + 500);

    let (edited, overview) = change_and_refresh(&app, "edit", || {
        app.update_entry(&entry["id"], expense_input(json!({ "amount": "7" })))
    });
    assert_eq!(overview["entries"][0], edited);
    assert_eq!(overview["recentlyAdded"][0], edited);
    assert_eq!(overview["balanceCentavos"], total - 700);
    assert_every_budget_spent(&overview, spent + 700);

    let (_, overview) = change_and_refresh(&app, "delete", || app.delete_entry(&entry["id"]));
    assert_ne!(overview["entries"][0]["id"], entry["id"]);
    // The first two are what the accounts started with. The transfers and then the expenses were added after
    // them in order, so these are their last IDs
    let last_id = 2 + TRANSFER_COUNT + ENTRY_COUNT;
    assert_eq!(overview["recentlyAdded"][0]["id"], last_id);
    assert_eq!(overview["recentlyAdded"][9]["id"], last_id - 9);
    assert_eq!(overview["balanceCentavos"], total);
    let (first, from, to) = (
        START_CENTAVOS - ENTRY_COUNT * 100,
        START_CENTAVOS - TRANSFER_COUNT * 100,
        TRANSFER_COUNT * 100,
    );
    assert_eq!(first_balances(&overview), [first, from, to]);

    let transfer = |amount: &str| {
        expense_input(json!({
            "entryType": "transfer", "amount": amount, "accountId": FROM, "toAccountId": TO,
        }))
    };
    let (saved, overview) =
        change_and_refresh(&app, "save a transfer", || app.create_entry(transfer("5")));
    assert_eq!(first_balances(&overview), [first, from - 500, to + 500]);
    let (_, overview) = change_and_refresh(&app, "edit a transfer", || {
        app.update_entry(&saved["id"], transfer("7"))
    });
    assert_eq!(first_balances(&overview), [first, from - 700, to + 700]);
    let (_, overview) =
        change_and_refresh(&app, "delete a transfer", || app.delete_entry(&saved["id"]));
    assert_eq!(first_balances(&overview), [first, from, to]);

    let (_, overview) = change_and_refresh(&app, "change a balance", || {
        app.edit_account(&json!(FROM), "Account 2", "bank", "5", from)
    });
    assert_eq!(first_balances(&overview), [first, 500, to]);
    assert_eq!(overview["balanceCentavos"], total - from + 500);
    let adjustment = &overview["recentlyAdded"][0];
    assert_eq!(adjustment["entryType"], "adjustment");
    let (_, overview) = change_and_refresh(&app, "delete a balance adjustment", || {
        app.delete_entry(&adjustment["id"])
    });
    assert_eq!(first_balances(&overview), [first, from, to]);
    assert_eq!(overview["balanceCentavos"], total);

    let (account, overview) =
        change_and_refresh(&app, "add an account", || app.create_account("New", "cash"));
    assert_eq!(overview["accounts"][ACCOUNT_COUNT], account);
    let (renamed, overview) = change_and_refresh(&app, "edit an account", || {
        app.update_account(&json!(FROM), "Renamed", "cash")
    });
    assert_eq!(overview["accounts"][1], renamed);
    let (_, overview) = change_and_refresh(&app, "delete an account", || {
        app.delete_account(&account["id"])
    });
    assert_eq!(
        overview["accounts"].as_array().unwrap().len(),
        ACCOUNT_COUNT
    );
    assert_eq!(first_balances(&overview), [first, from, to]);

    let forever = |name: &str| {
        let planned: Vec<Value> = EXPENSE_CATEGORIES
            .iter()
            .map(|category| json!({ "category": category, "amount": "5" }))
            .collect();
        budget_input(json!({
            "name": name,
            "startDate": "1900-01-01",
            "endDate": "9999-12-31",
            "plannedExpenses": planned,
        }))
    };
    let (budget, overview) =
        change_and_refresh(&app, "add a budget", || app.create_budget(forever("New")));
    assert_eq!(overview["budgets"][0], budget);
    assert_eq!(budget["spentCentavos"], spent);
    let (budget, overview) = change_and_refresh(&app, "edit a budget", || {
        app.update_budget(&budget["id"], forever("Edited"))
    });
    assert_eq!(overview["budgets"][0], budget);
    let (_, overview) =
        change_and_refresh(&app, "delete a budget", || app.delete_budget(&budget["id"]));
    assert_every_budget_spent(&overview, spent);
}
