//! The Total Balance through the commands.

mod common;

use common::{TestApp, expense_input, insert_expenses};
use serde_json::{Value, json};
use tempfile::TempDir;

/// Returns the ID of the saved income.
fn log_income(app: &TestApp, amount: &str) -> Value {
    let input = json!({ "entryType": "income", "amount": amount, "category": "salary" });
    app.create_entry(expense_input(input)).unwrap()["id"].clone()
}

fn log_expense(app: &TestApp, amount: &str) {
    app.create_entry(expense_input(json!({ "amount": amount })))
        .unwrap();
}

fn read_balance(app: &TestApp) -> Value {
    app.get_overview(100)["balanceCentavos"].clone()
}

#[test]
fn it_is_zero_without_entries() {
    let folder = TempDir::new().unwrap();

    assert_eq!(read_balance(&TestApp::open(folder.path())), 0);
}

#[test]
fn it_is_income_minus_expenses_and_survives_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());

    log_income(&app, "2,000.00");
    assert_eq!(read_balance(&app), 200_000);
    log_expense(&app, "12.50");
    assert_eq!(read_balance(&app), 198_750);

    drop(app);
    assert_eq!(read_balance(&TestApp::open(folder.path())), 198_750);
}

#[test]
fn it_is_negative_when_income_is_deleted_after_it_was_spent() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());

    let income = log_income(&app, "100");
    log_expense(&app, "30");
    app.delete_entry(&income).unwrap();

    assert_eq!(read_balance(&app), -3_000);
}

#[test]
fn it_stays_exact_for_amounts_that_floating_point_cannot_hold() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());

    for _ in 0..10 {
        log_income(&app, "0.10");
    }
    log_income(&app, "999,999,999.99");

    assert_eq!(read_balance(&app), 100_000_000_099_i64);
}

#[test]
fn a_rejected_entry_does_not_change_it() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    log_income(&app, "100");

    app.create_entry(expense_input(json!({ "amount": "0" })))
        .unwrap_err();

    assert_eq!(read_balance(&app), 10_000);
}

#[test]
fn it_covers_entries_that_are_not_listed() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_expenses(
        folder.path(),
        (0..150).map(|_| (100, "2026-12-01T10:00".to_owned())),
    );

    let overview = app.get_overview(100);

    assert_eq!(overview["entries"].as_array().unwrap().len(), 100);
    assert_eq!(overview["balanceCentavos"], -15_000);
}
