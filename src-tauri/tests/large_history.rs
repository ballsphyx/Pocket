//! Speed with 10,000 entries, 1,000 transfers, 20 accounts, and 100 budgets (003 SC-007, 005 SC-006), also with
//! 100 loans that have 100 payments each (006 SC-007).

mod common;

use std::path::Path;
use std::time::{Duration, Instant};

use common::{
    ACCOUNT_ID, TestApp, borrowed_input, budget_input, expense_input, insert_account,
    insert_budget, insert_expenses, insert_income, installment_input,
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

/// Opens the app with everything but loans.
fn open_with_history(folder: &Path) -> TestApp {
    let app = TestApp::open_with_account(folder);
    for number in 2..=ACCOUNT_COUNT {
        insert_account(folder, &format!("Account {number}"), "bank");
    }
    for account_id in [ACCOUNT_ID, FROM] {
        insert_income(folder, account_id, START_CENTAVOS);
    }
    insert_transfers(folder);
    insert_expenses(
        folder,
        (0..ENTRY_COUNT).map(|index| {
            let (day, hour, minute) = (index % 28 + 1, index % 24, index % 60);
            (100, format!("2026-11-{day:02}T{hour:02}:{minute:02}"))
        }),
    );
    // The slowest case: every budget includes every entry and plans every category
    let planned = EXPENSE_CATEGORIES.map(|category| (category, START_CENTAVOS));
    for _ in 0..BUDGET_COUNT {
        insert_budget(
            folder,
            ("1900-01-01", "9999-12-31"),
            START_CENTAVOS,
            &planned,
        );
    }
    app
}

#[test]
fn each_change_is_shown_within_a_second() {
    let folder = TempDir::new().unwrap();
    let app = open_with_history(folder.path());
    let total = 2 * START_CENTAVOS - ENTRY_COUNT * 100;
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

const LOAN_COUNT: i64 = 100;
const PAYMENT_COUNT: i64 = 100;

/// Adds loans of ₱1.00 a day, with as many payments made as are left. All payments are in every budget. Every budget
/// plans half of the loans, and the other half are due and not planned.
fn insert_loans(data_folder: &Path) {
    let numbers = |name: &str, count: i64| {
        format!(
            "{name} (number) AS (
                 SELECT 1 UNION ALL SELECT number + 1 FROM {name} WHERE number < {count}
             )"
        )
    };
    let loans = numbers("loan_numbers", LOAN_COUNT);
    let payments = numbers("payment_numbers", PAYMENT_COUNT);
    Connection::open(data_folder.join("pocket.db"))
        .unwrap()
        .execute_batch(&format!(
            "BEGIN;
             WITH RECURSIVE {loans}
             INSERT INTO loans
                 (id, kind, name, amount_centavos, payment_count, paid_before_count, next_due_date,
                  payment_interval)
             SELECT number, 'installment', 'Loan ' || number, 100, 2 * {PAYMENT_COUNT}, 0, '2026-11-01',
                    'daily'
             FROM loan_numbers;
             WITH RECURSIVE {payments}
             INSERT INTO entries (entry_type, loan_id, account_id, amount_centavos, occurred_at)
             SELECT 'payment', loans.id, {FROM}, 100, '2026-11-02T09:00' FROM loans, payment_numbers;
             INSERT INTO planned_loans (budget_id, loan_id, amount_centavos)
             SELECT budgets.id, loans.id, 100 FROM budgets, loans WHERE loans.id <= {LOAN_COUNT} / 2;
             COMMIT;"
        ))
        .unwrap();
}

/// 006 SC-007
#[test]
fn each_change_is_shown_within_a_second_with_many_loans() {
    let folder = TempDir::new().unwrap();
    let app = open_with_history(folder.path());
    insert_loans(folder.path());
    let paid = LOAN_COUNT * PAYMENT_COUNT * 100;
    let spent = ENTRY_COUNT * 100 + paid;
    let from = START_CENTAVOS - TRANSFER_COUNT * 100 - paid;
    let balance = |overview: &Value| first_balances(overview)[1];
    let assert_spent = |overview: &Value, centavos: i64| {
        let budgets = overview["budgets"].as_array().unwrap();
        assert_eq!(budgets.len(), BUDGET_COUNT);
        for budget in budgets {
            assert_eq!(budget["spentCentavos"], centavos);
        }
    };
    let before = app.get_overview(100);
    assert_spent(&before, spent);
    let budget = &before["budgets"][0];
    assert_eq!(budget["plannedExpenses"].as_array().unwrap().len(), 9 + 50);
    assert_eq!(budget["dueNotPlanned"].as_array().unwrap().len(), 50);

    let loan_id = json!(LOAN_COUNT);
    let (_, overview) =
        change_and_refresh(&app, "record a payment", || app.pay(&loan_id, FROM, ""));
    assert_eq!(balance(&overview), from - 100);
    assert_spent(&overview, spent + 100);
    let payment = &overview["recentlyAdded"][0]["id"];
    let (_, overview) =
        change_and_refresh(&app, "delete a payment", || app.delete_payment(payment));
    assert_eq!(balance(&overview), from);
    assert_spent(&overview, spent);

    let (loan, overview) = change_and_refresh(&app, "add a loan", || {
        app.create_loan(borrowed_input(json!({ "accountId": FROM })))
    });
    assert_eq!(balance(&overview), from + 300_000);
    change_and_refresh(&app, "edit a loan", || {
        app.update_loan(
            &loan["id"],
            borrowed_input(json!({ "accountId": FROM, "amount": "5" })),
        )
    });
    change_and_refresh(&app, "rename a loan", || {
        app.rename_loan(&loan_id, "New name")
    });
    change_and_refresh(&app, "delete a loan", || app.delete_loan(&loan["id"]));
    let (_, overview) = change_and_refresh(&app, "delete a loan that every budget plans", || {
        app.delete_loan(&json!(1))
    });
    assert_eq!(balance(&overview), from + PAYMENT_COUNT * 100);
    let spent = spent - PAYMENT_COUNT * 100;
    assert_spent(&overview, spent);

    let (entry, overview) = change_and_refresh(&app, "save an entry", || {
        app.create_entry(expense_input(json!({ "amount": "5" })))
    });
    assert_spent(&overview, spent + 500);
    change_and_refresh(&app, "edit an entry", || {
        app.update_entry(&entry["id"], expense_input(json!({ "amount": "7" })))
    });
    change_and_refresh(&app, "delete an entry", || app.delete_entry(&entry["id"]));
    change_and_refresh(&app, "change a balance", || {
        app.edit_account(
            &json!(FROM),
            "Account 2",
            "bank",
            "5",
            from + PAYMENT_COUNT * 100,
        )
    });

    let everything = || {
        let planned: Vec<Value> = (2..=LOAN_COUNT)
            .map(|id| json!({ "category": format!("loan-{id}"), "amount": "5" }))
            .collect();
        budget_input(json!({
            "startDate": "1900-01-01", "endDate": "9999-12-31", "plannedExpenses": planned,
        }))
    };
    let (budget, _) = change_and_refresh(&app, "add a budget", || app.create_budget(everything()));
    change_and_refresh(&app, "edit a budget", || {
        app.update_budget(&budget["id"], everything())
    });
    change_and_refresh(&app, "delete a budget", || app.delete_budget(&budget["id"]));
}

/// 006 SC-007
#[test]
fn the_longest_loan_is_opened_within_a_second() {
    let folder = TempDir::new().unwrap();
    let app = open_with_history(folder.path());
    let longest = installment_input(json!({
        "amount": "1", "paymentCount": "3650", "interval": "daily", "nextDueDate": "2026-01-01",
    }));
    let id = &app.create_loan(longest).unwrap()["id"];
    Connection::open(folder.path().join("pocket.db"))
        .unwrap()
        .execute(
            "WITH RECURSIVE numbers (number) AS (
                 SELECT 1 UNION ALL SELECT number + 1 FROM numbers WHERE number < 3649
             )
             INSERT INTO entries (entry_type, loan_id, account_id, amount_centavos, occurred_at)
             SELECT 'payment', ?1, ?2, 100, '2026-11-02T09:00' FROM numbers",
            params![id.as_i64().unwrap(), FROM],
        )
        .unwrap();

    let start = Instant::now();
    let details = app.get_loan_details(id);
    let elapsed = start.elapsed();

    println!("open: {elapsed:?}");
    assert!(elapsed < TIME_LIMIT, "{elapsed:?}");
    assert_eq!(details["dueDates"].as_array().unwrap().len(), 3_650);
    assert_eq!(details["history"].as_array().unwrap().len(), 3_649);
    assert_eq!(details["loan"]["leftCentavos"], 100);
}
