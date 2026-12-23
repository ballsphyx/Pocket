//! Managing accounts through the commands.

mod common;

use std::path::Path;

use common::{TestApp, expense_input, insert_account, insert_income};
use rusqlite::Connection;
use serde_json::{Value, json};
use tempfile::TempDir;

/// Makes the database refuse one kind of change, as it would when the disk is full.
fn refuse_changes(data_folder: &Path, kind: &str) {
    Connection::open(data_folder.join("pocket.db"))
        .unwrap()
        .execute_batch(&format!(
            "CREATE TRIGGER refuse BEFORE {kind} ON accounts
             BEGIN SELECT RAISE(ABORT, 'refused'); END;"
        ))
        .unwrap();
}

fn list_accounts(app: &TestApp) -> Value {
    app.get_overview(100)["accounts"].clone()
}

#[test]
fn accounts_of_each_type_are_listed_in_order_and_survive_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());

    let added: Vec<Value> = [("Wallet", "cash"), ("GCash", "eWallet"), ("BPI", "bank")]
        .map(|(name, account_type)| {
            let account = app.create_account(name, account_type).unwrap();
            assert_eq!(account["name"], name);
            assert_eq!(account["accountType"], account_type);
            assert_eq!(account["balanceCentavos"], 0);
            account
        })
        .into();

    assert_eq!(list_accounts(&app), json!(added));
    drop(app);
    assert_eq!(list_accounts(&TestApp::open(folder.path())), json!(added));
}

#[test]
fn a_refused_account_changes_nothing_and_reports_every_field() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    app.create_account("GCash", "eWallet").unwrap();
    let before = app.get_overview(100);

    let missing = app
        .call(
            "create_account",
            json!({ "input": { "name": " ", "accountType": null } }),
        )
        .unwrap_err();
    let taken = app.create_account(" gcash ", "cash").unwrap_err();

    assert_eq!(
        missing,
        json!({
            "kind": "validation",
            "fields": [
                { "field": "name", "message": "Enter a name." },
                { "field": "accountType", "message": "Choose a type." },
            ],
        })
    );
    assert_eq!(
        taken["fields"],
        json!([{
            "field": "name",
            "message": "You already have an account named GCash. Choose another name.",
        }])
    );
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn an_account_that_cannot_be_stored_gives_a_storage_error() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    app.get_overview(1);
    refuse_changes(folder.path(), "INSERT");

    let error = app.create_account("GCash", "eWallet").unwrap_err();

    assert_eq!(
        error,
        json!({
            "kind": "storage",
            "message": "Your saved data could not be read or changed. Please try again.",
        })
    );
    assert_eq!(list_accounts(&app), json!([]));
}

#[test]
fn a_name_that_another_window_has_just_taken_is_refused() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    let other_window = TestApp::open(folder.path());
    assert_eq!(list_accounts(&app), json!([]));

    other_window.create_account("GCash", "eWallet").unwrap();
    let error = app.create_account("GCASH", "bank").unwrap_err();

    assert_eq!(error["fields"][0]["field"], "name");
    assert_eq!(list_accounts(&app).as_array().unwrap().len(), 1);
}

#[test]
fn the_id_of_a_deleted_account_is_not_used_again() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    app.get_overview(1);
    let id = insert_account(folder.path(), "Old", "cash");
    Connection::open(folder.path().join("pocket.db"))
        .unwrap()
        .execute("DELETE FROM accounts", [])
        .unwrap();

    assert_ne!(app.create_account("New", "cash").unwrap()["id"], id);
}

/// Opens the app with "GCash" and "BPI", and returns their IDs.
fn open_with_two_accounts(folder: &Path) -> (TestApp, Value, Value) {
    let app = TestApp::open(folder);
    let gcash = app.create_account("GCash", "eWallet").unwrap()["id"].clone();
    let bpi = app.create_account("BPI", "bank").unwrap()["id"].clone();
    (app, gcash, bpi)
}

fn log_expense(app: &TestApp, account_id: &Value) -> Value {
    app.create_entry(expense_input(json!({ "accountId": account_id })))
        .unwrap()["id"]
        .clone()
}

fn log_income(app: &TestApp, account_id: &Value) -> Value {
    app.create_entry(income_input(account_id)).unwrap()["id"].clone()
}

fn income_input(account_id: &Value) -> Value {
    expense_input(json!({
        "entryType": "income", "category": "salary", "accountId": account_id,
    }))
}

fn log_transfer(app: &TestApp, from: &Value, to: &Value) -> Value {
    let input = json!({ "entryType": "transfer", "accountId": from, "toAccountId": to });
    app.create_entry(expense_input(input)).unwrap()["id"].clone()
}

fn account_not_found() -> Value {
    json!({ "kind": "notFound", "message": "This account no longer exists." })
}

fn in_use(message: &str) -> Value {
    json!({ "kind": "inUse", "message": message })
}

#[test]
fn an_edit_changes_only_the_name_and_type() {
    let folder = TempDir::new().unwrap();
    let (app, gcash, bpi) = open_with_two_accounts(folder.path());
    insert_income(folder.path(), gcash.as_i64().unwrap(), 5_000);
    log_expense(&app, &gcash);
    log_transfer(&app, &gcash, &bpi);
    log_transfer(&app, &bpi, &gcash);
    let before = app.get_overview(100);

    let edited = app
        .update_account(&gcash, "  Maya  Wallet ", "bank")
        .unwrap();

    assert_eq!(
        edited,
        json!({
            "id": gcash,
            "name": "Maya Wallet",
            "accountType": "bank",
            "balanceCentavos": 3_750,
            "inUseMessage": "Maya Wallet is used by 2 entries and 2 transfers. \
                             Move them to another account or delete them first.",
            "emptyMessage": null,
        })
    );
    let mut expected = before;
    expected["accounts"][0] = edited;
    assert_eq!(app.get_overview(100), expected);
    drop(app);
    assert_eq!(TestApp::open(folder.path()).get_overview(100), expected);
}

#[test]
fn an_edit_can_change_the_case_of_a_name_and_free_the_old_one() {
    let folder = TempDir::new().unwrap();
    let (app, gcash, bpi) = open_with_two_accounts(folder.path());

    assert_eq!(
        app.update_account(&gcash, "GCASH", "eWallet").unwrap()["name"],
        "GCASH"
    );
    let taken = app.update_account(&bpi, "gcash", "bank").unwrap_err();
    assert_eq!(
        taken["fields"],
        json!([{
            "field": "name",
            "message": "You already have an account named GCASH. Choose another name.",
        }])
    );

    app.update_account(&gcash, "Maya", "eWallet").unwrap();
    app.update_account(&bpi, "gcash", "bank").unwrap();
    assert_eq!(list_accounts(&app)[1]["name"], "gcash");
}

#[test]
fn an_unused_account_is_deleted_for_good() {
    let folder = TempDir::new().unwrap();
    let (app, gcash, bpi) = open_with_two_accounts(folder.path());

    assert_eq!(app.delete_account(&gcash), Ok(Value::Null));

    let left = list_accounts(&app);
    assert_eq!(left.as_array().unwrap().len(), 1);
    assert_eq!(left[0]["id"], bpi);
    drop(app);
    assert_eq!(list_accounts(&TestApp::open(folder.path())), left);
}

#[test]
fn an_account_in_use_is_not_deleted_until_nothing_uses_it() {
    let folder = TempDir::new().unwrap();
    let (app, gcash, bpi) = open_with_two_accounts(folder.path());
    let entry = log_income(&app, &gcash);
    // Together with the income, this leaves a balance of ₱0.00
    let transfer = log_transfer(&app, &gcash, &bpi);
    assert_eq!(app.read_account_balance(gcash.as_i64().unwrap()), 0);
    let before = app.get_overview(100);

    assert_eq!(
        app.delete_account(&gcash),
        Err(in_use(
            "GCash is used by 1 entry and 1 transfer. \
             Move them to another account or delete them first."
        ))
    );
    assert_eq!(
        app.delete_account(&bpi),
        Err(in_use(
            "BPI is used by 1 transfer. Move them to another account or delete them first."
        ))
    );
    assert_eq!(app.get_overview(100), before);
    assert_eq!(
        before["accounts"][0]["inUseMessage"],
        app.delete_account(&gcash).unwrap_err()["message"]
    );

    // Moved to another account, and deleted
    app.update_entry(&entry, income_input(&bpi)).unwrap();
    app.delete_entry(&transfer).unwrap();
    assert_eq!(list_accounts(&app)[0]["inUseMessage"], Value::Null);
    assert_eq!(app.delete_account(&gcash), Ok(Value::Null));
}

#[test]
fn an_account_that_is_gone_can_be_neither_edited_nor_deleted() {
    let folder = TempDir::new().unwrap();
    let (app, gcash, _) = open_with_two_accounts(folder.path());
    app.delete_account(&gcash).unwrap();

    // Also when the values are not valid
    assert_eq!(
        app.update_account(&gcash, "", "cash"),
        Err(account_not_found())
    );
    assert_eq!(app.delete_account(&gcash), Err(account_not_found()));
}

#[test]
fn a_change_that_cannot_be_stored_leaves_the_account_as_it_was() {
    for kind in ["UPDATE", "DELETE"] {
        let folder = TempDir::new().unwrap();
        let (app, gcash, _) = open_with_two_accounts(folder.path());
        let before = app.get_overview(100);
        refuse_changes(folder.path(), kind);

        let error = if kind == "UPDATE" {
            app.update_account(&gcash, "Maya", "bank")
        } else {
            app.delete_account(&gcash)
        }
        .unwrap_err();

        assert_eq!(error["kind"], "storage", "{kind}");
        assert_eq!(app.get_overview(100), before, "{kind}");
    }
}

#[test]
fn an_entry_cannot_use_an_account_that_another_window_has_just_deleted() {
    let folder = TempDir::new().unwrap();
    let (app, gcash, bpi) = open_with_two_accounts(folder.path());
    insert_income(folder.path(), bpi.as_i64().unwrap(), 5_000);
    let saved = log_expense(&app, &bpi);
    let other_window = TestApp::open(folder.path());
    other_window.delete_account(&gcash).unwrap();
    let before = app.get_overview(100);

    for (input, field) in [
        (json!({ "accountId": gcash }), "account"),
        (
            json!({ "entryType": "transfer", "accountId": gcash, "toAccountId": bpi }),
            "account",
        ),
        (
            json!({ "entryType": "transfer", "accountId": bpi, "toAccountId": gcash }),
            "toAccount",
        ),
    ] {
        let error = app.create_entry(expense_input(input)).unwrap_err();
        assert_eq!(error["fields"][0]["field"], field);
    }
    let error = app
        .update_entry(&saved, expense_input(json!({ "accountId": gcash })))
        .unwrap_err();
    assert_eq!(error["fields"][0]["field"], "account");
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn an_account_that_another_window_has_just_used_cannot_be_deleted() {
    let folder = TempDir::new().unwrap();
    let (app, gcash, _) = open_with_two_accounts(folder.path());
    assert_eq!(list_accounts(&app)[0]["inUseMessage"], Value::Null);
    let other_window = TestApp::open(folder.path());
    log_income(&other_window, &gcash);

    let error = app.delete_account(&gcash).unwrap_err();

    assert_eq!(error["kind"], "inUse");
    assert_eq!(list_accounts(&app).as_array().unwrap().len(), 2);
}
