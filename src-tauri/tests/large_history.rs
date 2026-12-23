//! Speed with 10,000 saved entries (SC-004).

mod common;

use std::time::{Duration, Instant};

use common::{TestApp, expense_input, insert_expenses};
use serde_json::{Value, json};
use tempfile::TempDir;

const ENTRY_COUNT: i64 = 10_000;
const TIME_LIMIT: Duration = Duration::from_secs(1);

/// Changes an entry and reads the screen's data again, which together must stay within the limit.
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

#[test]
fn each_change_is_shown_within_a_second() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    app.get_overview(1);
    insert_expenses(
        folder.path(),
        (0..ENTRY_COUNT).map(|index| {
            let (day, hour, minute) = (index % 28 + 1, index % 24, index % 60);
            (100, format!("2026-11-{day:02}T{hour:02}:{minute:02}"))
        }),
    );

    let (entry, overview) = change_and_refresh(&app, "save", || {
        app.create_entry(expense_input(json!({ "amount": "5" })))
    });
    assert_eq!(overview["entries"][0], entry);
    assert_eq!(overview["entries"].as_array().unwrap().len(), 100);
    assert_eq!(overview["recentlyAdded"][0], entry);
    assert_eq!(overview["recentlyAdded"].as_array().unwrap().len(), 10);
    assert_eq!(overview["balanceCentavos"], -ENTRY_COUNT * 100 - 500);

    let (edited, overview) = change_and_refresh(&app, "edit", || {
        app.update_entry(&entry["id"], expense_input(json!({ "amount": "7" })))
    });
    assert_eq!(overview["entries"][0], edited);
    assert_eq!(overview["recentlyAdded"][0], edited);
    assert_eq!(overview["balanceCentavos"], -ENTRY_COUNT * 100 - 700);

    let (_, overview) = change_and_refresh(&app, "delete", || app.delete_entry(&entry["id"]));
    assert_ne!(overview["entries"][0]["id"], entry["id"]);
    // The entries from before were added in order, so their IDs are 1 to 10,000
    assert_eq!(overview["recentlyAdded"][0]["id"], ENTRY_COUNT);
    assert_eq!(overview["recentlyAdded"][9]["id"], ENTRY_COUNT - 9);
    assert_eq!(overview["balanceCentavos"], -ENTRY_COUNT * 100);
}
