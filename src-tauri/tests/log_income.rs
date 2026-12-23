//! Logging income through the commands.

mod common;

use common::{TestApp, expense_input};
use serde_json::{Value, json};
use tempfile::TempDir;

fn income_input(replacements: Value) -> Value {
    let mut input = expense_input(json!({
        "entryType": "income",
        "amount": "2,000",
        "category": "salary",
    }));
    for (field, value) in replacements.as_object().unwrap() {
        input[field] = value.clone();
    }
    input
}

#[test]
fn saved_income_is_listed_as_income() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());

    let entry = app.create_entry(income_input(json!({}))).unwrap();

    assert_eq!(entry["entryType"], "income");
    assert_eq!(entry["amountCentavos"], 200_000);
    assert_eq!(entry["category"], "salary");
    assert_eq!(app.get_overview(100)["entries"], json!([entry]));
}

#[test]
fn income_cannot_have_an_expense_category() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());

    let error = app
        .create_entry(income_input(json!({ "category": "food" })))
        .unwrap_err();

    assert_eq!(error["kind"], "validation");
    assert_eq!(error["fields"][0]["field"], "category");
    assert_eq!(app.get_overview(100)["entries"], json!([]));
}
