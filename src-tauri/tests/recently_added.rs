//! The entries added last, through the commands.

mod common;

use common::{TestApp, expense_input, insert_expenses};
use serde_json::{Value, json};
use tempfile::TempDir;

/// Logs income of ₱1.00, ₱2.00, and so on, all without a date, and returns their IDs in that order.
fn log_income(app: &TestApp, count: usize) -> Vec<Value> {
    (1..=count)
        .map(|pesos| {
            let input = json!({ "amount": pesos.to_string() });
            app.create_entry(income_input(input)).unwrap()["id"].clone()
        })
        .collect()
}

fn income_input(replacements: Value) -> Value {
    let mut input = expense_input(replacements);
    input["entryType"] = json!("income");
    input["category"] = json!("salary");
    input
}

fn list_recently_added(app: &TestApp, limit: u32) -> Vec<Value> {
    app.get_overview(limit)["recentlyAdded"]
        .as_array()
        .unwrap()
        .clone()
}

fn list_recently_added_ids(app: &TestApp) -> Vec<Value> {
    list_recently_added(app, 100)
        .iter()
        .map(|entry| entry["id"].clone())
        .collect()
}

fn reverse(ids: &[Value]) -> Vec<Value> {
    ids.iter().rev().cloned().collect()
}

#[test]
fn it_holds_the_last_10_or_all_when_there_are_fewer() {
    for count in [0, 3, 10, 12] {
        let folder = TempDir::new().unwrap();
        let app = TestApp::open_with_account(folder.path());

        let ids = log_income(&app, count);

        let last_ids = &ids[count.saturating_sub(10)..];
        assert_eq!(
            list_recently_added_ids(&app),
            reverse(last_ids),
            "with {count} entries"
        );
    }
}

#[test]
fn an_entry_dated_last_year_comes_first_and_is_complete() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let ids = log_income(&app, 10);

    let old = app
        .create_entry(expense_input(json!({
            "date": "2025-01-31", "time": "08:00", "note": "Found a receipt"
        })))
        .unwrap();

    let recently_added = list_recently_added(&app, 100);
    assert_eq!(recently_added.len(), 10);
    assert_eq!(recently_added[0], old);
    assert!(!list_recently_added_ids(&app).contains(&ids[0]));
    // The full list keeps its own order
    assert_eq!(app.list_entries(100, "id").last(), Some(&old["id"]));
}

#[test]
fn it_does_not_depend_on_the_limit() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let ids = log_income(&app, 12);

    for limit in [1, 5, 100] {
        let listed: Vec<Value> = list_recently_added(&app, limit)
            .iter()
            .map(|entry| entry["id"].clone())
            .collect();
        assert_eq!(listed, reverse(&ids[2..]), "with a limit of {limit}");
    }
}

#[test]
fn an_edited_entry_keeps_its_place() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let ids = log_income(&app, 3);

    let edited = app
        .update_entry(
            &ids[1],
            income_input(json!({ "amount": "99", "date": "2025-01-31", "time": "08:00" })),
        )
        .unwrap();

    assert_eq!(list_recently_added_ids(&app), reverse(&ids));
    assert_eq!(list_recently_added(&app, 100)[1], edited);
}

#[test]
fn a_deleted_entry_makes_room_for_the_next() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let ids = log_income(&app, 11);

    app.delete_entry(&ids[10]).unwrap();
    assert_eq!(list_recently_added_ids(&app), reverse(&ids[..10]));

    // The next entry never takes the place of the deleted one
    let next = app.create_entry(expense_input(json!({}))).unwrap();
    assert_eq!(list_recently_added_ids(&app)[0], next["id"]);
    assert_ne!(next["id"], ids[10]);
}

#[test]
fn the_balance_covers_entries_that_are_not_among_them() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_expenses(
        folder.path(),
        (0..12).map(|_| (100, "2026-12-01T10:00".to_owned())),
    );

    let overview = app.get_overview(100);

    assert_eq!(overview["recentlyAdded"].as_array().unwrap().len(), 10);
    assert_eq!(overview["balanceCentavos"], -1_200);
}

#[test]
fn the_order_survives_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    log_income(&app, 3);
    app.create_entry(income_input(
        json!({ "date": "2025-01-31", "time": "08:00" }),
    ))
    .unwrap();
    let before = list_recently_added(&app, 100);
    assert_eq!(before.len(), 4);

    drop(app);

    assert_eq!(
        list_recently_added(&TestApp::open(folder.path()), 100),
        before
    );
}
