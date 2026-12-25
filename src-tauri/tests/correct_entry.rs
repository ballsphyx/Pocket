//! Editing and deleting entries through the commands.

mod common;

use std::path::Path;

use common::{ACCOUNT_ID, TestApp, expense_input, insert_account, insert_expenses, insert_income};
use rusqlite::Connection;
use serde_json::{Value, json};
use tempfile::TempDir;

const MISSING_ID: i64 = 999;

/// Logs income of ₱225.00 and an expense of ₱125.00, and returns the expense.
fn log_example_entries(app: &TestApp) -> Value {
    app.create_entry(expense_input(json!({
        "entryType": "income",
        "amount": "225",
        "category": "salary",
        "date": "2026-12-01",
        "time": "09:00",
    })))
    .unwrap();
    app.create_entry(expense_input(json!({
        "amount": "125",
        "note": "Lunch",
        "date": "2026-12-02",
        "time": "18:30",
    })))
    .unwrap()
}

/// Makes the database refuse one kind of change, as it would when the disk is full.
fn refuse_changes(data_folder: &Path, kind: &str) {
    Connection::open(data_folder.join("pocket.db"))
        .unwrap()
        .execute_batch(&format!(
            "CREATE TRIGGER refuse BEFORE {kind} ON entries
             BEGIN SELECT RAISE(ABORT, 'refused'); END;"
        ))
        .unwrap();
}

#[test]
fn an_edit_changes_every_field_and_survives_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let expense = log_example_entries(&app);

    let edited = app
        .update_entry(
            &expense["id"],
            json!({
                "entryType": "income",
                "amount": "1,000.05",
                "category": "gifts",
                "accountId": ACCOUNT_ID,
                "note": " From Sam ",
                "date": "2026-11-30",
                "time": "07:45",
            }),
        )
        .unwrap();

    assert_eq!(
        edited,
        json!({
            "id": expense["id"],
            "entryType": "income",
            "amountCentavos": 100_005,
            "category": "gifts",
            "accountId": ACCOUNT_ID,
            "toAccountId": null,
            "loanId": null,
            "note": "From Sam",
            "occurredAt": "2026-11-30T07:45",
        })
    );
    drop(app);
    let overview = TestApp::open(folder.path()).get_overview(100);
    assert_eq!(overview["entries"].as_array().unwrap().len(), 2);
    assert_eq!(overview["entries"][1], edited);
    assert_eq!(overview["balanceCentavos"], 122_505);
}

#[test]
fn an_edited_amount_corrects_the_balance() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let expense = log_example_entries(&app);
    assert_eq!(app.get_overview(100)["balanceCentavos"], 10_000);

    app.update_entry(&expense["id"], expense_input(json!({ "amount": "12.50" })))
        .unwrap();

    assert_eq!(app.get_overview(100)["balanceCentavos"], 21_250);
}

#[test]
fn an_edit_can_remove_the_note_and_keeps_a_cleared_date_and_time() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let expense = log_example_entries(&app);

    let edited = app
        .update_entry(&expense["id"], expense_input(json!({})))
        .unwrap();

    assert_eq!(edited["note"], Value::Null);
    assert_eq!(edited["occurredAt"], "2026-12-02T18:30");
}

#[test]
fn an_edit_accepts_an_unchanged_date_and_time_in_the_future() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    insert_expenses(folder.path(), [(1250, "2999-01-01T09:00".to_owned())]);
    let id = &app.list_entries(1, "id")[0];

    let edited = app
        .update_entry(
            id,
            expense_input(json!({ "amount": "20", "date": "2999-01-01", "time": "09:00" })),
        )
        .unwrap();
    let error = app
        .update_entry(
            id,
            expense_input(json!({ "date": "2999-01-01", "time": "09:01" })),
        )
        .unwrap_err();

    assert_eq!(edited["amountCentavos"], 2_000);
    assert_eq!(edited["occurredAt"], "2999-01-01T09:00");
    assert_eq!(error["fields"][0]["field"], "dateTime");
}

#[test]
fn a_changed_type_needs_a_matching_category() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let expense = log_example_entries(&app);
    let before = app.get_overview(100);

    let error = app
        .update_entry(
            &expense["id"],
            expense_input(json!({ "entryType": "income", "category": "food" })),
        )
        .unwrap_err();

    assert_eq!(error["kind"], "validation");
    assert_eq!(error["fields"][0]["field"], "category");
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn a_rejected_edit_reports_every_field_and_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let expense = log_example_entries(&app);
    let before = app.get_overview(100);

    let error = app
        .update_entry(
            &expense["id"],
            expense_input(json!({ "amount": "0", "category": null, "date": "2026-12-01" })),
        )
        .unwrap_err();

    assert_eq!(error["kind"], "validation");
    assert_eq!(error["fields"].as_array().unwrap().len(), 3);
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn a_deleted_entry_is_gone_from_the_list_and_balance_and_survives_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let expense = log_example_entries(&app);

    assert_eq!(app.delete_entry(&expense["id"]), Ok(Value::Null));

    drop(app);
    let overview = TestApp::open(folder.path()).get_overview(100);
    assert_eq!(overview["entries"].as_array().unwrap().len(), 1);
    assert_eq!(overview["entries"][0]["entryType"], "income");
    assert_eq!(overview["balanceCentavos"], 22_500);
}

#[test]
fn a_missing_entry_is_reported_and_nothing_else_changes() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    log_example_entries(&app);
    let before = app.get_overview(100);

    let missing = json!(MISSING_ID);
    let edit_error = app.update_entry(&missing, expense_input(json!({})));
    let delete_error = app.delete_entry(&missing);

    let not_found: Value =
        serde_json::from_str(include_str!("../../tests/fixtures/not-found-error.json")).unwrap();
    assert_eq!(edit_error, Err(not_found.clone()));
    assert_eq!(delete_error, Err(not_found));
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn an_edit_that_cannot_be_stored_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let expense = log_example_entries(&app);
    let before = app.get_overview(100);
    refuse_changes(folder.path(), "UPDATE");

    let error = app
        .update_entry(&expense["id"], expense_input(json!({})))
        .unwrap_err();

    assert_eq!(error["kind"], "storage");
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn a_deletion_that_cannot_be_stored_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let expense = log_example_entries(&app);
    let before = app.get_overview(100);
    refuse_changes(folder.path(), "DELETE");

    let error = app.delete_entry(&expense["id"]).unwrap_err();

    assert_eq!(error["kind"], "storage");
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn an_edit_moves_the_right_amounts_between_accounts() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let gcash = insert_account(folder.path(), "GCash", "eWallet");
    for account_id in [ACCOUNT_ID, gcash] {
        insert_income(folder.path(), account_id, 12_000);
    }
    let entry = app
        .create_entry(expense_input(json!({ "amount": "120" })))
        .unwrap();
    let read_balances = || {
        let total = app.get_overview(1)["balanceCentavos"].as_i64().unwrap();
        (
            app.read_account_balance(ACCOUNT_ID),
            app.read_account_balance(gcash),
            total,
        )
    };
    assert_eq!(read_balances(), (0, 12_000, 12_000));

    for (account_id, amount, expected) in [
        (gcash, "120", (12_000, 0, 12_000)),
        (gcash, "50", (12_000, 7_000, 19_000)),
        (ACCOUNT_ID, "70", (5_000, 12_000, 17_000)),
    ] {
        let edited = app
            .update_entry(
                &entry["id"],
                expense_input(json!({ "amount": amount, "accountId": account_id })),
            )
            .unwrap();

        assert_eq!(edited["accountId"], account_id);
        assert_eq!(read_balances(), expected);
    }

    app.delete_entry(&entry["id"]).unwrap();
    assert_eq!(read_balances(), (12_000, 12_000, 24_000));
}

#[test]
fn an_edit_that_takes_more_than_an_account_has_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let gcash = insert_account(folder.path(), "GCash", "eWallet");
    insert_income(folder.path(), ACCOUNT_ID, 2_000);
    let expense = app.create_entry(expense_input(json!({}))).unwrap();
    let before = app.get_overview(100);

    for (input, field) in [
        (json!({ "amount": "20.01" }), "balance"),
        (json!({ "accountId": gcash }), "account"),
    ] {
        let error = app
            .update_entry(&expense["id"], expense_input(input))
            .unwrap_err();

        assert_eq!(error["fields"].as_array().unwrap().len(), 1);
        assert_eq!(error["fields"][0]["field"], field);
        assert_eq!(app.get_overview(100), before);
    }

    // Everything that it had before the expense
    app.update_entry(&expense["id"], expense_input(json!({ "amount": "20" })))
        .unwrap();
    assert_eq!(app.read_account_balance(ACCOUNT_ID), 0);
}

#[test]
fn an_expense_of_a_negative_account_can_still_be_corrected() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_expenses(folder.path(), [(1250, "2026-12-01T09:00".to_owned())]);
    let id = &app.list_entries(1, "id")[0];

    for (amount, balance) in [("12.50", -1_250), ("5", -500)] {
        let input = expense_input(json!({ "amount": amount, "note": "Lunch" }));
        assert_eq!(app.update_entry(id, input).unwrap()["note"], "Lunch");
        assert_eq!(app.read_account_balance(ACCOUNT_ID), balance);
    }
}

#[test]
fn an_edit_without_an_account_that_exists_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let expense = log_example_entries(&app);
    let before = app.get_overview(100);

    for account_id in [Value::Null, json!(999)] {
        let error = app
            .update_entry(
                &expense["id"],
                expense_input(json!({ "accountId": account_id })),
            )
            .unwrap_err();

        assert_eq!(error["fields"][0]["field"], "account");
    }
    assert_eq!(app.get_overview(100), before);
}
