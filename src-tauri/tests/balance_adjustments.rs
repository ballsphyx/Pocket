//! Balance adjustments, through the commands.

mod common;

use chrono::{Local, NaiveDateTime};
use common::{
    ACCOUNT_ID, OPENING_CENTAVOS, TestApp, expense_input, insert_account, insert_adjustment,
};
use rusqlite::Connection;
use serde_json::{Value, json};
use tempfile::TempDir;

const OTHER_ACCOUNT_ID: i64 = ACCOUNT_ID + 1;
const NOON: &str = "2026-12-01T12:00";

/// Opens the app with ₱1,000.00 in "Wallet" and nothing in "GCash".
fn open_with_two_accounts(folder: &TempDir) -> TestApp {
    let app = TestApp::open_with_money(folder.path());
    assert_eq!(
        insert_account(folder.path(), "GCash", "eWallet"),
        OTHER_ACCOUNT_ID
    );
    app
}

fn read_balances(app: &TestApp) -> [i64; 3] {
    [
        app.read_account_balance(ACCOUNT_ID),
        app.read_account_balance(OTHER_ACCOUNT_ID),
        app.get_overview(1)["balanceCentavos"].as_i64().unwrap(),
    ]
}

fn transfer_input(amount: &str) -> Value {
    expense_input(json!({
        "entryType": "transfer",
        "amount": amount,
        "category": null,
        "toAccountId": OTHER_ACCOUNT_ID,
    }))
}

fn read_ids(entries: &Value) -> Vec<i64> {
    entries
        .as_array()
        .unwrap()
        .iter()
        .map(|entry| entry["id"].as_i64().unwrap())
        .collect()
}

#[test]
fn an_adjustment_changes_the_balance_of_its_account_and_the_total() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);

    insert_adjustment(folder.path(), ACCOUNT_ID, -15_000, NOON);
    insert_adjustment(folder.path(), OTHER_ACCOUNT_ID, 2_500, NOON);

    let expected = [
        OPENING_CENTAVOS - 15_000,
        2_500,
        OPENING_CENTAVOS - 15_000 + 2_500,
    ];
    assert_eq!(read_balances(&app), expected);
    drop(app);
    assert_eq!(read_balances(&TestApp::open(folder.path())), expected);
}

#[test]
fn an_adjustment_is_listed_with_its_difference() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    let id = insert_adjustment(folder.path(), OTHER_ACCOUNT_ID, -15_000, NOON);

    let overview = app.get_overview(10);

    let expected = json!({
        "id": id,
        "entryType": "adjustment",
        "amountCentavos": -15_000,
        "category": null,
        "accountId": OTHER_ACCOUNT_ID,
        "toAccountId": null,
        "loanId": null,
        "note": null,
        "occurredAt": NOON,
    });
    assert_eq!(overview["entries"][0], expected);
    assert_eq!(overview["recentlyAdded"][0], expected);
}

#[test]
fn both_lists_order_and_count_adjustments_like_entries() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    // IDs 2 to 13, added from the newest date to the oldest
    let ids: Vec<i64> = (0..12)
        .map(|number| {
            let occurred_at = format!("2026-12-{:02}T12:00", 20 - number);
            if number % 2 == 0 {
                insert_adjustment(folder.path(), ACCOUNT_ID, 100, &occurred_at)
            } else {
                let input = expense_input(json!({
                    "date": &occurred_at[..10],
                    "time": "12:00",
                }));
                app.create_entry(input).unwrap()["id"].as_i64().unwrap()
            }
        })
        .collect();

    let overview = app.get_overview(5);
    assert_eq!(read_ids(&overview["entries"]), ids[..5]);
    assert_eq!(overview["hasMore"], true);
    let last_added: Vec<i64> = ids.iter().rev().take(10).copied().collect();
    assert_eq!(read_ids(&overview["recentlyAdded"]), last_added);

    // The 12 and the income that the account started with
    let everything = app.get_overview(13);
    assert_eq!(everything["entries"].as_array().unwrap().len(), 13);
    assert_eq!(everything["hasMore"], false);
}

#[test]
fn what_can_be_taken_from_an_account_includes_its_adjustments() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    insert_adjustment(folder.path(), ACCOUNT_ID, -90_000, NOON);

    for input in [
        expense_input(json!({ "amount": "100.01" })),
        transfer_input("100.01"),
    ] {
        let error = app.create_entry(input).unwrap_err();
        assert_eq!(error["fields"][0]["field"], "balance", "{error}");
        assert!(error.to_string().contains("₱100.00"), "{error}");
    }
    app.create_entry(transfer_input("60")).unwrap();
    app.create_entry(expense_input(json!({ "amount": "40" })))
        .unwrap();
    assert_eq!(read_balances(&app), [0, 6_000, 6_000]);
}

#[test]
fn an_adjustment_cannot_be_made_or_edited_as_an_entry() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    let id = json!(insert_adjustment(folder.path(), ACCOUNT_ID, -15_000, NOON));
    let entry = app.create_entry(expense_input(json!({}))).unwrap()["id"].clone();
    let before = app.get_overview(100);
    let as_adjustment = expense_input(json!({ "entryType": "adjustment", "category": null }));

    for result in [
        app.create_entry(as_adjustment.clone()),
        app.update_entry(&entry, as_adjustment.clone()),
        app.update_entry(&id, as_adjustment),
        app.update_entry(&id, expense_input(json!({}))),
        app.update_entry(&id, transfer_input("1")),
    ] {
        assert_eq!(
            result,
            Err(json!({
                "kind": "validation",
                "fields": [{
                    "field": "entryType",
                    "message": "A balance adjustment can only be made by editing an account, \
                                and cannot be changed.",
                }],
            }))
        );
    }
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn deleting_an_adjustment_changes_the_balance_back_even_below_zero() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    let down = insert_adjustment(folder.path(), ACCOUNT_ID, -15_000, NOON);
    let up = insert_adjustment(folder.path(), OTHER_ACCOUNT_ID, 5_000, NOON);
    let input = expense_input(json!({ "amount": "50", "accountId": OTHER_ACCOUNT_ID }));
    app.create_entry(input).unwrap();

    assert_eq!(app.delete_entry(&json!(down)), Ok(Value::Null));
    assert_eq!(read_balances(&app), [OPENING_CENTAVOS, 0, OPENING_CENTAVOS]);

    assert_eq!(app.delete_entry(&json!(up)), Ok(Value::Null));
    let expected = [OPENING_CENTAVOS, -5_000, OPENING_CENTAVOS - 5_000];
    assert_eq!(read_balances(&app), expected);
    assert_eq!(
        app.delete_entry(&json!(up)).unwrap_err()["kind"],
        "notFound"
    );

    drop(app);
    let app = TestApp::open(folder.path());
    assert_eq!(read_balances(&app), expected);
    assert!(
        app.list_entries(100, "entryType")
            .iter()
            .all(|entry_type| entry_type != "adjustment")
    );
}

#[test]
fn an_account_is_not_deleted_until_its_adjustments_are() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    let account = json!(OTHER_ACCOUNT_ID);
    let first = insert_adjustment(folder.path(), OTHER_ACCOUNT_ID, 5_000, NOON);
    let second = insert_adjustment(folder.path(), OTHER_ACCOUNT_ID, -5_000, NOON);

    for (id, message) in [
        (
            first,
            "GCash is used by 2 balance adjustments. Delete them first.",
        ),
        (
            second,
            "GCash is used by 1 balance adjustment. Delete it first.",
        ),
    ] {
        assert_eq!(
            app.delete_account(&account),
            Err(json!({ "kind": "inUse", "message": message }))
        );
        assert_eq!(app.get_overview(1)["accounts"][1]["inUseMessage"], message);
        app.delete_entry(&json!(id)).unwrap();
    }

    assert_eq!(app.delete_account(&account), Ok(Value::Null));
}

/// Changes the balance of "Wallet" in a form that opened with `shown_centavos`.
fn change_balance(app: &TestApp, balance: &str, shown_centavos: i64) -> Result<Value, Value> {
    app.edit_account(
        &json!(ACCOUNT_ID),
        "Wallet",
        "cash",
        balance,
        shown_centavos,
    )
}

fn list_adjustments(app: &TestApp) -> Vec<Value> {
    app.get_overview(100)["recentlyAdded"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|entry| entry["entryType"] == "adjustment")
        .cloned()
        .collect()
}

fn list_differences(app: &TestApp) -> Vec<Value> {
    list_adjustments(app)
        .iter()
        .map(|adjustment| adjustment["amountCentavos"].clone())
        .collect()
}

#[test]
fn a_changed_balance_is_saved_exactly_and_recorded_once() {
    for (balance, centavos) in [("1,250.50", 125_050), ("350", 35_000), ("0", 0)] {
        let folder = TempDir::new().unwrap();
        let app = open_with_two_accounts(&folder);
        insert_adjustment(folder.path(), OTHER_ACCOUNT_ID, 7_000, NOON);
        let start_of_minute = |moment: NaiveDateTime| moment.format("%Y-%m-%dT%H:%M").to_string();

        let before = start_of_minute(Local::now().naive_local());
        let account = change_balance(&app, balance, OPENING_CENTAVOS).unwrap();
        let after = start_of_minute(Local::now().naive_local());

        assert_eq!(account["balanceCentavos"], centavos);
        let expected = [centavos, 7_000, centavos + 7_000];
        assert_eq!(read_balances(&app), expected);
        let adjustment = list_adjustments(&app)[0].clone();
        let occurred_at = adjustment["occurredAt"].as_str().unwrap().to_owned();
        assert!((before..=after).contains(&occurred_at), "{occurred_at}");
        assert_eq!(
            adjustment,
            json!({
                "id": 3,
                "entryType": "adjustment",
                "amountCentavos": centavos - OPENING_CENTAVOS,
                "category": null,
                "accountId": ACCOUNT_ID,
                "toAccountId": null,
                "loanId": null,
                "note": null,
                "occurredAt": occurred_at,
            })
        );
        assert_eq!(list_adjustments(&app).len(), 2);

        let overview = app.get_overview(100);
        drop(app);
        assert_eq!(TestApp::open(folder.path()).get_overview(100), overview);
    }
}

#[test]
fn a_new_name_and_type_with_the_same_balance_record_nothing() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);

    // Written in another way than the form shows it
    let account = app
        .edit_account(
            &json!(ACCOUNT_ID),
            "Purse",
            "bank",
            "1000",
            OPENING_CENTAVOS,
        )
        .unwrap();

    assert_eq!(account["name"], "Purse");
    assert_eq!(account["accountType"], "bank");
    assert_eq!(account["balanceCentavos"], OPENING_CENTAVOS);
    assert_eq!(list_adjustments(&app), Vec::<Value>::new());
}

#[test]
fn a_negative_account_can_be_renamed_and_filled_but_not_changed_to_another_negative_balance() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    insert_adjustment(folder.path(), ACCOUNT_ID, -OPENING_CENTAVOS - 3_000, NOON);
    let edit = |name: &str, balance: &str| {
        app.edit_account(&json!(ACCOUNT_ID), name, "cash", balance, -3_000)
    };

    assert_eq!(edit("Purse", "-30.00").unwrap()["balanceCentavos"], -3_000);
    assert_eq!(list_adjustments(&app).len(), 1);

    let error = edit("Purse", "-20.00").unwrap_err();
    assert_eq!(error["fields"][0]["field"], "accountBalance");

    assert_eq!(edit("Purse", "5").unwrap()["balanceCentavos"], 500);
    assert_eq!(list_differences(&app)[0], 3_500);
}

#[test]
fn a_refused_balance_changes_nothing_about_the_account() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    let before = app.get_overview(100);

    for (balance, message) in [
        ("", "Enter a balance."),
        (
            "-50",
            "The balance cannot be negative. Enter ₱0.00 or more.",
        ),
        (
            "1.234",
            "Enter a balance with only digits and up to two decimal places, such as 1,250.50.",
        ),
        (
            "1,000,000,000",
            "Enter a balance of ₱999,999,999.99 or less.",
        ),
    ] {
        assert_eq!(
            app.edit_account(
                &json!(ACCOUNT_ID),
                "Purse",
                "bank",
                balance,
                OPENING_CENTAVOS
            ),
            Err(json!({
                "kind": "validation",
                "fields": [{ "field": "accountBalance", "message": message }],
            }))
        );
    }

    assert_eq!(app.get_overview(100), before);
}

#[test]
fn a_balance_that_cannot_be_stored_leaves_the_name_and_type_as_they_were() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    let before = app.get_overview(100);
    Connection::open(folder.path().join("pocket.db"))
        .unwrap()
        .execute_batch(
            "CREATE TRIGGER refuse_changes BEFORE INSERT ON entries
             BEGIN SELECT RAISE(ABORT, 'refused by the test'); END",
        )
        .unwrap();

    let error = app
        .edit_account(&json!(ACCOUNT_ID), "Purse", "bank", "5", OPENING_CENTAVOS)
        .unwrap_err();

    assert_eq!(error["kind"], "storage");
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn an_unchanged_balance_keeps_the_change_of_another_window_and_a_different_one_wins() {
    let folder = TempDir::new().unwrap();
    let first = open_with_two_accounts(&folder);
    let second = TestApp::open(folder.path());

    // Both forms opened with ₱1,000.00
    change_balance(&second, "500", OPENING_CENTAVOS).unwrap();
    let account = change_balance(&first, "1,000.00", OPENING_CENTAVOS).unwrap();
    assert_eq!(account["balanceCentavos"], 50_000);
    // Typed again, in another way
    let account = change_balance(&first, "1000", OPENING_CENTAVOS).unwrap();
    assert_eq!(account["balanceCentavos"], 50_000);
    assert_eq!(list_differences(&first), [-50_000]);

    // The same as what the other window saved
    let account = change_balance(&first, "500", OPENING_CENTAVOS).unwrap();
    assert_eq!(account["balanceCentavos"], 50_000);
    assert_eq!(list_differences(&first), [-50_000]);

    let account = change_balance(&first, "300", OPENING_CENTAVOS).unwrap();
    assert_eq!(account["balanceCentavos"], 30_000);
    assert_eq!(list_differences(&second), [-20_000, -50_000]);
}

#[test]
fn the_balance_of_an_account_that_is_gone_cannot_be_changed() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);
    let id = json!(OTHER_ACCOUNT_ID);
    app.delete_account(&id).unwrap();

    // Also when the balance is not valid
    for balance in ["5", "-5"] {
        assert_eq!(
            app.edit_account(&id, "GCash", "eWallet", balance, 0),
            Err(json!({ "kind": "notFound", "message": "This account no longer exists." }))
        );
    }
    assert_eq!(list_adjustments(&app), Vec::<Value>::new());
}

#[test]
fn a_new_account_cannot_be_given_a_balance() {
    let folder = TempDir::new().unwrap();
    let app = open_with_two_accounts(&folder);

    let input = json!({
        "name": "BPI", "accountType": "bank", "balance": "500", "shownBalanceCentavos": 0,
    });
    let account = app
        .call("create_account", json!({ "input": input }))
        .unwrap();

    assert_eq!(account["balanceCentavos"], 0);
    assert_eq!(app.read_account_balance(account["id"].as_i64().unwrap()), 0);
    assert_eq!(list_adjustments(&app), Vec::<Value>::new());
}
