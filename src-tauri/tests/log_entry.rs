//! Logging and listing entries through the commands.

mod common;

use std::fs;

use chrono::Local;
use common::{ACCOUNT_ID, TestApp, expense_input, insert_account, insert_expenses};
use serde_json::{Value, json};
use tempfile::TempDir;

fn current_minute() -> String {
    Local::now().format("%Y-%m-%dT%H:%M").to_string()
}

#[test]
fn list_categories_returns_the_categories_for_each_type() {
    let folder = TempDir::new().unwrap();
    let expected: Value =
        serde_json::from_str(include_str!("../../tests/fixtures/categories.json")).unwrap();

    let categories = TestApp::open(folder.path()).call("list_categories", json!({}));

    assert_eq!(categories, Ok(expected));
}

#[test]
fn a_new_app_has_no_entries() {
    let folder = TempDir::new().unwrap();

    let overview = TestApp::open(folder.path()).get_overview(100);

    assert_eq!(overview["entries"], json!([]));
    assert_eq!(overview["hasMore"], json!(false));
}

#[test]
fn a_saved_expense_is_returned_and_listed() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());

    let earliest = current_minute();
    let entry = app
        .create_entry(expense_input(json!({ "note": " Lunch with Sam " })))
        .unwrap();
    let latest = current_minute();

    assert_eq!(entry["entryType"], "expense");
    assert_eq!(entry["amountCentavos"], 1250);
    assert_eq!(entry["category"], "food");
    assert_eq!(entry["note"], "Lunch with Sam");
    let occurred_at = entry["occurredAt"].as_str().unwrap();
    assert!(earliest.as_str() <= occurred_at && occurred_at <= latest.as_str());
    assert_eq!(app.get_overview(100)["entries"], json!([entry]));
}

#[test]
fn an_entry_without_a_note_has_none() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());

    app.create_entry(expense_input(json!({}))).unwrap();

    assert_eq!(app.list_entries(100, "note"), [Value::Null]);
}

#[test]
fn entries_are_unchanged_after_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    app.create_entry(expense_input(json!({ "note": "Rice\nFish 🐟" })))
        .unwrap();
    let before = app.get_overview(100);
    drop(app);

    assert_eq!(before["entries"].as_array().unwrap().len(), 1);
    assert_eq!(TestApp::open(folder.path()).get_overview(100), before);
}

#[test]
fn entries_are_listed_newest_first() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_expenses(
        folder.path(),
        [
            (1, "2026-12-01T10:00".to_owned()),
            (2, "2026-12-03T10:00".to_owned()),
            (3, "2025-12-31T23:59".to_owned()),
            (4, "2026-12-03T09:59".to_owned()),
        ],
    );

    assert_eq!(app.list_entries(100, "amountCentavos"), [2, 4, 1, 3]);
}

#[test]
fn entries_from_the_same_minute_are_listed_last_added_first() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_expenses(
        folder.path(),
        (1..=3).map(|amount| (amount, "2026-12-01T10:00".to_owned())),
    );

    assert_eq!(app.list_entries(100, "amountCentavos"), [3, 2, 1]);
}

#[test]
fn only_the_requested_number_of_entries_is_listed() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_expenses(
        folder.path(),
        (1..=101).map(|amount| (amount, "2026-12-01T10:00".to_owned())),
    );

    let first_page = app.get_overview(100);
    let amounts = app.list_entries(100, "amountCentavos");
    assert_eq!(amounts.len(), 100);
    assert_eq!((&amounts[0], &amounts[99]), (&json!(101), &json!(2)));
    assert_eq!(first_page["hasMore"], json!(true));

    let everything = app.get_overview(200);
    assert_eq!(everything["entries"].as_array().unwrap().len(), 101);
    assert_eq!(everything["hasMore"], json!(false));
    assert_eq!(app.get_overview(101)["hasMore"], json!(false));
}

#[test]
fn an_invalid_entry_is_not_saved_and_every_field_is_reported() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());

    let error = app
        .create_entry(expense_input(json!({ "amount": "", "category": null })))
        .unwrap_err();

    assert_eq!(error["kind"], "validation");
    let fields: Vec<&Value> = error["fields"]
        .as_array()
        .unwrap()
        .iter()
        .map(|error| &error["field"])
        .collect();
    assert_eq!(fields, ["amount", "category"]);
    assert_eq!(app.get_overview(100)["entries"], json!([]));
}

#[test]
fn data_that_cannot_be_opened_gives_a_storage_error() {
    let folder = TempDir::new().unwrap();
    fs::write(
        folder.path().join("pocket.db"),
        "not a database".repeat(100),
    )
    .unwrap();
    let app = TestApp::open(folder.path());

    let read_error = app
        .call("get_overview", json!({ "limit": 100 }))
        .unwrap_err();
    let save_error = app.create_entry(expense_input(json!({}))).unwrap_err();

    for error in [read_error, save_error] {
        assert_eq!(error["kind"], "storage");
        let message = error["message"].as_str().unwrap();
        assert!(!message.contains("pocket.db"), "{message}");
    }
}

#[test]
fn an_entry_changes_only_the_balance_of_its_account_and_the_total() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let gcash = insert_account(folder.path(), "GCash", "eWallet");

    app.create_entry(expense_input(json!({
        "entryType": "income", "category": "salary", "amount": "1,000", "accountId": gcash
    })))
    .unwrap();
    let entry = app
        .create_entry(expense_input(json!({ "amount": "120" })))
        .unwrap();

    assert_eq!(entry["accountId"], ACCOUNT_ID);
    assert_eq!(app.read_account_balance(ACCOUNT_ID), -12_000);
    assert_eq!(app.read_account_balance(gcash), 100_000);
    assert_eq!(app.get_overview(100)["balanceCentavos"], 88_000);
}

#[test]
fn accounts_and_balances_are_the_same_after_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_account(folder.path(), "BPI", "bank");
    app.create_entry(expense_input(json!({}))).unwrap();
    let before = app.get_overview(100)["accounts"].clone();
    drop(app);

    assert_eq!(
        before,
        json!([
            { "id": 1, "name": "Wallet", "accountType": "cash", "balanceCentavos": -1_250,
              "inUseMessage": "Wallet is used by 1 entry. \
                               Move them to another account or delete them first." },
            { "id": 2, "name": "BPI", "accountType": "bank", "balanceCentavos": 0,
              "inUseMessage": null },
        ])
    );
    assert_eq!(
        TestApp::open(folder.path()).get_overview(100)["accounts"],
        before
    );
}

#[test]
fn an_entry_without_an_account_that_exists_is_never_saved() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());

    for account_id in [Value::Null, json!(999)] {
        let error = app
            .create_entry(expense_input(json!({ "accountId": account_id })))
            .unwrap_err();

        assert_eq!(
            error,
            json!({
                "kind": "validation",
                "fields": [{ "field": "account", "message": "Choose an account." }],
            })
        );
    }
    assert_eq!(app.get_overview(100)["entries"], json!([]));
}

#[test]
fn without_accounts_there_are_none_and_the_balance_is_zero() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());

    app.create_entry(expense_input(json!({}))).unwrap_err();

    let overview = app.get_overview(100);
    assert_eq!(overview["accounts"], json!([]));
    assert_eq!(overview["entries"], json!([]));
    assert_eq!(overview["balanceCentavos"], 0);
}
