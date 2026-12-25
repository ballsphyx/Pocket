//! Choosing between the two themes (007 FR-014 and FR-016).

mod common;

use std::fs;

use common::{TestApp, borrowed_input, budget_input, expense_input};
use serde_json::json;
use tempfile::TempDir;

#[test]
fn the_theme_is_standard_until_another_one_is_chosen() {
    let folder = TempDir::new().unwrap();

    for _ in 0..2 {
        assert_eq!(
            TestApp::open(folder.path()).get_theme(),
            Ok(json!("standard"))
        );
    }
}

#[test]
fn the_chosen_theme_is_still_there_after_reopening() {
    let folder = TempDir::new().unwrap();

    // The second time, each is already saved
    for theme in ["sakura", "sakura", "standard", "standard", "sakura"] {
        let app = TestApp::open(folder.path());
        assert_eq!(app.set_theme(theme), Ok(json!(null)));
        assert_eq!(app.get_theme(), Ok(json!(theme)));
        drop(app);

        assert_eq!(TestApp::open(folder.path()).get_theme(), Ok(json!(theme)));
    }
}

#[test]
fn an_unknown_theme_is_refused_and_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    app.set_theme("sakura").unwrap();

    for unknown in ["", "Sakura", "pink"] {
        assert!(app.set_theme(unknown).is_err(), "{unknown}");
    }
    assert!(app.call("set_theme", json!({})).is_err());
    assert_eq!(app.get_theme(), Ok(json!("sakura")));
}

#[test]
fn a_database_that_cannot_be_opened_gives_a_storage_error_and_is_left_unchanged() {
    let folder = TempDir::new().unwrap();
    let file = folder.path().join("pocket.db");
    let damaged = b"This was a database once, but something wrote over it.".repeat(40);
    fs::write(&file, &damaged).unwrap();
    let app = TestApp::open(folder.path());

    for result in [app.get_theme(), app.set_theme("sakura")] {
        assert_eq!(result.unwrap_err()["kind"], "storage");
    }
    assert_eq!(fs::read(file).unwrap(), damaged);
}

#[test]
fn choosing_a_theme_changes_nothing_else_that_is_saved() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    app.create_entry(expense_input(json!({}))).unwrap();
    app.create_budget(budget_input(json!({}))).unwrap();
    app.create_loan(borrowed_input(json!({}))).unwrap();
    let overview = app.get_overview(100);

    for theme in ["sakura", "standard"] {
        app.set_theme(theme).unwrap();
        assert_eq!(app.get_overview(100), overview);
    }
}
