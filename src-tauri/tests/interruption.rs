//! Stops the app in the middle of changes (FR-012).
//!
//! The test starts itself again as a second process, which makes one change after another and
//! reports each finished one. Killing that process at different moments must leave the entries as
//! they were after its last reported change, or after the one it was making.

mod common;

use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;
use std::time::Duration;

use common::{TestApp, expense_input};
use serde_json::{Value, json};
use tempfile::TempDir;

const FOLDER_VARIABLE: &str = "POCKET_INTERRUPTION_TEST_FOLDER";
const REPORT: &str = "finished change ";
const ROUNDS: u64 = 12;

/// The input for the entry that is changed, where every value depends on the version.
fn input_for(version: u64) -> Value {
    let (entry_type, category) = if version.is_multiple_of(2) {
        ("income", "salary")
    } else {
        ("expense", "food")
    };
    expense_input(json!({
        "entryType": entry_type,
        "amount": format!("{}", version + 1),
        "category": category,
        "note": format!("Version {version}"),
        "date": "2026-12-01",
        "time": format!("{:02}:{:02}", version / 60 % 24, version % 60),
    }))
}

/// Makes the numbered change. Every three changes create an entry, edit it, and delete it.
fn make_change(app: &TestApp, number: u64) {
    match number % 3 {
        0 => {
            app.create_entry(input_for(number)).unwrap();
        }
        1 => {
            let id = &app.list_entries(1, "id")[0];
            app.update_entry(id, input_for(number)).unwrap();
        }
        _ => {
            let id = &app.list_entries(1, "id")[0];
            app.delete_entry(id).unwrap();
        }
    }
}

/// What the list shows after a number of finished changes, without the ID.
fn expected_entries(finished_changes: u64) -> Vec<Value> {
    if finished_changes.is_multiple_of(3) {
        return Vec::new();
    }
    let version = finished_changes - 1;
    let input = input_for(version);
    vec![json!({
        "entryType": input["entryType"],
        "amountCentavos": (version + 1) * 100,
        "category": input["category"],
        "note": input["note"],
        "occurredAt": format!(
            "{}T{}",
            input["date"].as_str().unwrap(),
            input["time"].as_str().unwrap()
        ),
    })]
}

/// Runs in the second process until that is killed. Does nothing in a normal test run.
#[test]
fn make_changes_until_stopped() {
    let Some(folder) = std::env::var_os(FOLDER_VARIABLE) else {
        return;
    };
    let app = TestApp::open(Path::new(&folder));
    let mut finished_changes = 0;
    loop {
        make_change(&app, finished_changes);
        finished_changes += 1;
        // Written directly, because the test runner holds back what `println!` writes
        writeln!(std::io::stdout(), "{REPORT}{finished_changes}").unwrap();
    }
}

/// Lets a second process make changes for a while, kills it, and returns its last finished change.
fn make_changes_and_stop(folder: &Path, running_time: Duration) -> u64 {
    let mut process = Command::new(std::env::current_exe().unwrap())
        .args(["make_changes_until_stopped", "--exact", "--nocapture"])
        .env(FOLDER_VARIABLE, folder)
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut lines = BufReader::new(process.stdout.take().unwrap()).lines();

    let read_report = |line: String| line.split_once(REPORT)?.1.parse::<u64>().ok();
    let mut finished_changes = lines
        .by_ref()
        .find_map(|line| read_report(line.unwrap()))
        .expect("the second process must finish a change");
    thread::sleep(running_time);
    process.kill().unwrap();
    process.wait().unwrap();

    // Reading on after the kill finds every change that was reported before it
    for number in lines.map_while(Result::ok).filter_map(read_report) {
        finished_changes = number;
    }
    finished_changes
}

#[test]
fn a_change_is_fully_applied_or_not_applied_when_the_app_is_stopped() {
    for round in 0..ROUNDS {
        let folder = TempDir::new().unwrap();
        let finished = make_changes_and_stop(folder.path(), Duration::from_micros(7_300 * round));

        let app = TestApp::open(folder.path());
        let mut overview = app.get_overview(100);
        for entry in overview["entries"].as_array_mut().unwrap() {
            entry.as_object_mut().unwrap().remove("id");
        }

        let possible = [expected_entries(finished), expected_entries(finished + 1)];
        let entries = overview["entries"].as_array().unwrap();
        println!("stopped after {finished} changes");
        assert!(
            possible.contains(entries),
            "after {finished} changes the entries were {entries:?}"
        );

        // The app must also still work
        app.create_entry(expense_input(json!({}))).unwrap();
    }
}
