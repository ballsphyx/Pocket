//! Choosing between dark and light, and between the two themes (007 FR-014 and FR-016, 008 FR-018 to FR-020).

mod common;

use std::fs;
use std::path::Path;
use std::time::{Duration, Instant};

use common::{TestApp, borrowed_input, budget_input, expense_input, look};
use pocket_lib::database::Database;
use pocket_lib::look::{Mode, read_mode_early};
use rusqlite::Connection;
use serde_json::json;
use tempfile::TempDir;

const LOOKS: [(&str, &str); 4] = [
    ("dark", "standard"),
    ("dark", "sakura"),
    ("light", "standard"),
    ("light", "sakura"),
];

/// What the app knows before it opens its window.
fn read_early(folder: &Path) -> Mode {
    read_mode_early(&Database::new(folder))
}

#[test]
fn the_look_is_dark_and_standard_until_another_one_is_chosen() {
    let folder = TempDir::new().unwrap();

    for _ in 0..2 {
        assert_eq!(
            TestApp::open(folder.path()).get_look(),
            Ok(look("dark", "standard"))
        );
    }
}

#[test]
fn the_chosen_look_is_still_there_after_reopening() {
    let folder = TempDir::new().unwrap();

    for (mode, theme) in LOOKS.into_iter().chain(LOOKS.into_iter().rev()) {
        let app = TestApp::open(folder.path());
        // The second time, it is already saved
        for _ in 0..2 {
            assert_eq!(app.set_look(mode, theme), Ok(json!(null)));
            assert_eq!(app.get_look(), Ok(look(mode, theme)));
        }
        drop(app);

        assert_eq!(
            TestApp::open(folder.path()).get_look(),
            Ok(look(mode, theme))
        );
    }
}

#[test]
fn an_older_choice_that_arrives_late_does_not_replace_a_newer_one() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());

    app.set_numbered_look("light", "sakura", 8).unwrap();
    assert_eq!(
        app.set_numbered_look("light", "standard", 7),
        Ok(json!(null))
    );
    assert_eq!(app.get_look(), Ok(look("light", "sakura")));

    app.set_numbered_look("dark", "sakura", 9).unwrap();
    assert_eq!(app.get_look(), Ok(look("dark", "sakura")));
}

#[test]
fn an_older_choice_is_saved_when_the_newer_one_could_not_be() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    app.get_look().unwrap();
    let file = Connection::open(folder.path().join("pocket.db")).unwrap();
    file.execute_batch(
        "CREATE TRIGGER refuse BEFORE INSERT ON preferences BEGIN SELECT RAISE(ABORT, 'full'); END;",
    )
    .unwrap();
    app.set_numbered_look("light", "sakura", 2).unwrap_err();
    file.execute_batch("DROP TRIGGER refuse;").unwrap();

    app.set_numbered_look("light", "standard", 1).unwrap();

    assert_eq!(app.get_look(), Ok(look("light", "standard")));
}

#[test]
fn an_unknown_look_is_refused_and_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    app.set_look("light", "sakura").unwrap();

    for (mode, theme) in [
        ("dark", ""),
        ("dark", "Sakura"),
        ("dark", "pink"),
        ("", "standard"),
        ("Dark", "standard"),
        ("dim", "standard"),
    ] {
        assert!(app.set_look(mode, theme).is_err(), "{mode} {theme}");
    }
    for incomplete in [
        json!({}),
        json!({ "look": { "mode": "dark" } }),
        json!({ "look": { "theme": "standard" } }),
    ] {
        assert!(app.call("set_look", incomplete).is_err());
    }
    assert_eq!(app.get_look(), Ok(look("light", "sakura")));
}

#[test]
fn a_database_that_cannot_be_opened_gives_a_storage_error_and_is_left_unchanged() {
    let folder = TempDir::new().unwrap();
    let file = folder.path().join("pocket.db");
    let damaged = b"This was a database once, but something wrote over it.".repeat(40);
    fs::write(&file, &damaged).unwrap();
    assert_eq!(read_early(folder.path()), Mode::Dark);
    let app = TestApp::open(folder.path());

    for result in [app.get_look(), app.set_look("light", "sakura")] {
        assert_eq!(result.unwrap_err()["kind"], "storage");
    }
    assert_eq!(fs::read(file).unwrap(), damaged);
}

#[test]
fn choosing_a_look_changes_nothing_else_that_is_saved() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    app.create_entry(expense_input(json!({}))).unwrap();
    app.create_budget(budget_input(json!({}))).unwrap();
    app.create_loan(borrowed_input(json!({}))).unwrap();
    let overview = app.get_overview(100);

    for (mode, theme) in LOOKS {
        app.set_look(mode, theme).unwrap();
        assert_eq!(app.get_overview(100), overview);
    }
}

#[test]
fn the_window_can_get_the_mode_too() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());

    for mode in ["light", "dark"] {
        assert_eq!(
            app.call("set_window_mode", json!({ "mode": mode })),
            Ok(json!(null))
        );
    }
    assert!(
        app.call("set_window_mode", json!({ "mode": "dim" }))
            .is_err()
    );
    // That is not a choice, and needs no database
    assert!(!folder.path().join("pocket.db").exists());
}

#[test]
fn the_saved_mode_is_known_before_the_database_is_opened() {
    let folder = TempDir::new().unwrap();

    for (mode, expected) in [
        ("light", Mode::Light),
        ("dark", Mode::Dark),
        ("light", Mode::Light),
    ] {
        TestApp::open(folder.path())
            .set_look(mode, "sakura")
            .unwrap();
        assert_eq!(read_early(folder.path()), expected);
    }
}

#[test]
fn reading_the_mode_early_never_creates_or_changes_a_file() {
    let folder = TempDir::new().unwrap();
    let missing = folder.path().join("missing");
    for empty in [folder.path(), &missing] {
        assert_eq!(read_early(empty), Mode::Dark);
    }
    assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 0);

    // No choice yet
    TestApp::open(folder.path()).get_look().unwrap();
    assert_eq!(read_early(folder.path()), Mode::Dark);

    // From before the light mode existed
    let file = folder.path().join("pocket.db");
    Connection::open(&file)
        .unwrap()
        .execute_batch(
            "ALTER TABLE preferences DROP COLUMN mode;
             INSERT INTO preferences (id, theme) VALUES (1, 'sakura');
             PRAGMA user_version = 6;",
        )
        .unwrap();
    let before = fs::read(&file).unwrap();
    assert_eq!(read_early(folder.path()), Mode::Dark);
    assert!(fs::read(&file).unwrap() == before);
}

#[test]
fn reading_the_mode_early_does_not_wait_for_a_locked_file() {
    let folder = TempDir::new().unwrap();
    TestApp::open(folder.path())
        .set_look("light", "standard")
        .unwrap();
    let other = Connection::open(folder.path().join("pocket.db")).unwrap();
    other.execute_batch("BEGIN EXCLUSIVE").unwrap();

    let start = Instant::now();
    assert_eq!(read_early(folder.path()), Mode::Dark);
    assert!(start.elapsed() < Duration::from_secs(1));

    other.execute_batch("ROLLBACK").unwrap();
    assert_eq!(read_early(folder.path()), Mode::Light);
}
