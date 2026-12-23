//! Logging and listing entries through the commands.

mod common;

use std::fs;

use chrono::Local;
use common::{
    ACCOUNT_ID, OPENING_CENTAVOS, TestApp, expense_input, insert_account, insert_expenses,
    insert_income,
};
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
    let app = TestApp::open_with_money(folder.path());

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
    assert_eq!(app.get_overview(1)["entries"], json!([entry]));
    assert_eq!(app.list_entries(100, "entryType"), ["expense", "income"]);
}

#[test]
fn an_entry_without_a_note_has_none() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());

    app.create_entry(expense_input(json!({}))).unwrap();

    assert_eq!(app.list_entries(1, "note"), [Value::Null]);
}

#[test]
fn entries_are_unchanged_after_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    app.create_entry(expense_input(json!({ "note": "Rice\nFish 🐟" })))
        .unwrap();
    let before = app.get_overview(100);
    drop(app);

    assert_eq!(before["entries"].as_array().unwrap().len(), 2);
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
    let app = TestApp::open_with_money(folder.path());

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
    assert_eq!(app.list_entries(100, "entryType"), ["income"]);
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
    let app = TestApp::open_with_money(folder.path());
    let gcash = insert_account(folder.path(), "GCash", "eWallet");

    app.create_entry(expense_input(json!({
        "entryType": "income", "category": "salary", "amount": "1,000", "accountId": gcash
    })))
    .unwrap();
    let entry = app
        .create_entry(expense_input(json!({ "amount": "120" })))
        .unwrap();

    assert_eq!(entry["accountId"], ACCOUNT_ID);
    assert_eq!(
        app.read_account_balance(ACCOUNT_ID),
        OPENING_CENTAVOS - 12_000
    );
    assert_eq!(app.read_account_balance(gcash), 100_000);
    assert_eq!(
        app.get_overview(100)["balanceCentavos"],
        OPENING_CENTAVOS + 88_000
    );
}

#[test]
fn accounts_and_balances_are_the_same_after_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    insert_account(folder.path(), "BPI", "bank");
    app.create_entry(expense_input(json!({}))).unwrap();
    let before = app.get_overview(100)["accounts"].clone();
    drop(app);

    assert_eq!(
        before,
        json!([
            { "id": 1, "name": "Wallet", "accountType": "cash", "balanceCentavos": 98_750,
              "inUseMessage": "Wallet is used by 2 entries. \
                               Move them to another account or delete them first.",
              "emptyMessage": null },
            { "id": 2, "name": "BPI", "accountType": "bank", "balanceCentavos": 0,
              "inUseMessage": null,
              "emptyMessage": "This account is empty. \
                               Choose another one, or log income to it first." },
        ])
    );
    assert_eq!(
        TestApp::open(folder.path()).get_overview(100)["accounts"],
        before
    );
}

fn refused(field: &str, message: &str) -> Result<Value, Value> {
    Err(json!({
        "kind": "validation",
        "fields": [{ "field": field, "message": message }],
    }))
}

#[test]
fn an_expense_of_an_empty_account_is_never_saved() {
    for account_type in ["cash", "eWallet", "bank"] {
        for balance_centavos in [0, -3_000] {
            let folder = TempDir::new().unwrap();
            let app = TestApp::open_with_money(folder.path());
            let empty = insert_account(folder.path(), "Empty", account_type);
            if balance_centavos != 0 {
                insert_income(folder.path(), empty, 1_000);
                let expense = expense_input(json!({ "accountId": empty, "amount": "10" }));
                app.create_entry(expense).unwrap();
                // Spends the same money twice, as before this was refused
                rusqlite::Connection::open(folder.path().join("pocket.db"))
                    .unwrap()
                    .execute(
                        "UPDATE entries SET amount_centavos = 4000
                         WHERE entry_type = 'expense' AND account_id = ?1",
                        [empty],
                    )
                    .unwrap();
            }
            assert_eq!(app.read_account_balance(empty), balance_centavos);
            let before = app.get_overview(100);

            let result = app.create_entry(expense_input(json!({ "accountId": empty })));

            let message = "This account is empty. Choose another one, or log income to it first.";
            assert_eq!(result, refused("account", message));
            assert_eq!(before["accounts"][1]["emptyMessage"], message);
            assert_eq!(app.get_overview(100), before);
        }
    }
}

#[test]
fn an_expense_can_take_everything_an_account_has_but_no_more() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let before = app.get_overview(100);

    assert_eq!(
        app.create_entry(expense_input(json!({ "amount": "1000.01" }))),
        refused(
            "balance",
            "This is more than the account has. Enter ₱1,000.00 or less, or choose another account."
        )
    );
    assert_eq!(app.get_overview(100), before);

    app.create_entry(expense_input(json!({ "amount": "1000" })))
        .unwrap();
    assert_eq!(app.read_account_balance(ACCOUNT_ID), 0);
}

#[test]
fn two_windows_cannot_spend_the_same_money() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let other_window = TestApp::open(folder.path());
    let everything = || expense_input(json!({ "amount": "1000" }));

    other_window.create_entry(everything()).unwrap();

    let error = app.create_entry(everything()).unwrap_err();
    assert_eq!(error["fields"][0]["field"], "account");
    assert_eq!(app.read_account_balance(ACCOUNT_ID), 0);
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
