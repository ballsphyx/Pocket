//! Managing budgets through the commands.

mod common;

use std::fs;
use std::path::Path;

use common::{TestApp, budget_input, expense_input, read_output_of};
use rusqlite::Connection;
use serde_json::{Value, json};
use tempfile::TempDir;

/// Makes the database refuse one kind of change to a table, as it would when the disk is full.
fn refuse_changes(data_folder: &Path, kind: &str, table: &str) {
    Connection::open(data_folder.join("pocket.db"))
        .unwrap()
        .execute_batch(&format!(
            "CREATE TRIGGER refuse BEFORE {kind} ON {table}
             BEGIN SELECT RAISE(ABORT, 'refused'); END;"
        ))
        .unwrap();
}

fn list_budgets(app: &TestApp) -> Value {
    app.get_overview(1)["budgets"].clone()
}

/// Everything in an overview except the budgets.
fn read_all_but_budgets(app: &TestApp) -> Value {
    let mut overview = app.get_overview(100);
    overview.as_object_mut().unwrap().remove("budgets");
    overview
}

/// With money and two entries in December 2026: ₱12.50 spent on food, and ₱50.00 received.
fn open_with_entries(folder: &Path) -> TestApp {
    let app = TestApp::open_with_money(folder);
    for input in [
        json!({}),
        json!({ "entryType": "income", "category": "gifts", "amount": "50" }),
    ] {
        let mut input = expense_input(input);
        input["date"] = json!("2026-12-01");
        input["time"] = json!("08:00");
        app.create_entry(input).unwrap();
    }
    app
}

#[test]
fn a_new_budget_is_listed_with_everything_that_was_entered_and_survives_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());

    let budget = app
        .create_budget(budget_input(json!({ "name": "  Christmas\n trip " })))
        .unwrap();

    assert_eq!(budget["name"], "Christmas trip");
    assert_eq!(budget["startDate"], "2026-12-01");
    assert_eq!(budget["endDate"], "2026-12-31");
    assert_eq!(budget["dayCount"], 31);
    assert_eq!(budget["expectedIncomeCentavos"], 2_000_000);
    assert_eq!(budget["plannedCentavos"], 800_000);
    assert_eq!(budget["remainingCentavos"], 2_000_000);
    let planned = |category, label, centavos| {
        json!({
            "category": category,
            "label": label,
            "isLoanDeleted": false,
            "plannedCentavos": centavos,
            "spentCentavos": 0,
            "leftCentavos": centavos,
        })
    };
    assert_eq!(
        budget["plannedExpenses"],
        json!([
            planned("food", "Food", 600_000),
            planned("transport", "Transport", 200_000)
        ])
    );
    assert_eq!(list_budgets(&app), json!([budget]));
    drop(app);
    assert_eq!(list_budgets(&TestApp::open(folder.path())), json!([budget]));
}

#[test]
fn a_new_budget_already_has_what_was_logged_on_its_days_and_changes_nothing_else() {
    let folder = TempDir::new().unwrap();
    let app = open_with_entries(folder.path());
    let before = read_all_but_budgets(&app);

    let budget = app.create_budget(budget_input(json!({}))).unwrap();

    assert_eq!(budget["spentCentavos"], 1_250);
    assert_eq!(budget["receivedCentavos"], 5_000);
    assert_eq!(budget["plannedExpenses"][0]["leftCentavos"], 598_750);
    assert_eq!(read_all_but_budgets(&app), before);
}

#[test]
fn two_budgets_can_have_the_same_name_and_dates() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());

    let first = app.create_budget(budget_input(json!({}))).unwrap();
    let second = app.create_budget(budget_input(json!({}))).unwrap();

    assert_ne!(first["id"], second["id"]);
    assert_eq!(list_budgets(&app), json!([second, first]));
}

#[test]
fn a_refused_budget_changes_nothing_and_reports_every_field() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());

    let error = app
        .create_budget(json!({
            "name": "",
            "startDate": "",
            "endDate": "2026-12-31",
            "expectedIncome": "",
            "plannedExpenses": [
                { "category": "food", "amount": "5" },
                { "category": null, "amount": "" },
            ],
        }))
        .unwrap_err();

    assert_eq!(
        error,
        json!({
            "kind": "validation",
            "fields": [
                { "field": "name", "message": "Enter a name." },
                { "field": "startDate", "message": "Enter a start date that exists." },
                { "field": "expectedIncome", "message": "Enter an amount." },
                { "field": "plannedCategory", "index": 1, "message": "Choose a category." },
                { "field": "plannedAmount", "index": 1, "message": "Enter an amount." },
            ],
        })
    );
    assert_eq!(list_budgets(&app), json!([]));
}

#[test]
fn a_budget_that_cannot_be_stored_gives_a_storage_error_and_changes_nothing() {
    for table in ["budgets", "planned_expenses"] {
        let folder = TempDir::new().unwrap();
        let app = open_with_entries(folder.path());
        let before = app.get_overview(100);
        refuse_changes(folder.path(), "INSERT", table);

        let error = app.create_budget(budget_input(json!({}))).unwrap_err();

        assert_eq!(error["kind"], "storage", "{table}");
        assert_eq!(app.get_overview(100), before, "{table}");
    }
}

fn budget_not_found() -> Value {
    json!({ "kind": "notFound", "message": "This budget no longer exists." })
}

#[test]
fn every_value_of_a_budget_can_be_changed() {
    let folder = TempDir::new().unwrap();
    let app = open_with_entries(folder.path());
    let other = app
        .create_budget(budget_input(json!({ "name": "Other" })))
        .unwrap();
    let id = app.create_budget(budget_input(json!({}))).unwrap()["id"].clone();
    let everything_else = read_all_but_budgets(&app);

    // Food is changed, Transport is removed, and Health is added
    let budget = app
        .update_budget(
            &id,
            budget_input(json!({
                "name": "Early December",
                "startDate": "2026-11-30",
                "endDate": "2026-12-15",
                "expectedIncome": "15,000.50",
                "plannedExpenses": [
                    { "category": "health", "amount": "300" },
                    { "category": "food", "amount": "10" },
                ],
            })),
        )
        .unwrap();

    assert_eq!(budget["id"], id);
    assert_eq!(budget["name"], "Early December");
    assert_eq!(budget["startDate"], "2026-11-30");
    assert_eq!(budget["dayCount"], 16);
    assert_eq!(budget["expectedIncomeCentavos"], 1_500_050);
    assert_eq!(
        budget["plannedExpenses"],
        json!([
            { "category": "food", "label": "Food", "isLoanDeleted": false, "plannedCentavos": 1_000, "spentCentavos": 1_250, "leftCentavos": -250 },
            { "category": "health", "label": "Health", "isLoanDeleted": false, "plannedCentavos": 30_000, "spentCentavos": 0, "leftCentavos": 30_000 },
        ])
    );
    let listed = list_budgets(&app);
    assert_eq!(listed.as_array().unwrap().len(), 2);
    assert!(listed.as_array().unwrap().contains(&budget));
    assert!(listed.as_array().unwrap().contains(&other));
    assert_eq!(read_all_but_budgets(&app), everything_else);
    drop(app);
    assert_eq!(list_budgets(&TestApp::open(folder.path())), listed);
}

#[test]
fn the_amounts_of_two_planned_expenses_can_be_swapped() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    let id = app.create_budget(budget_input(json!({}))).unwrap()["id"].clone();

    let budget = app
        .update_budget(
            &id,
            budget_input(json!({
                "plannedExpenses": [
                    { "category": "transport", "amount": "6,000" },
                    { "category": "food", "amount": "2,000" },
                ],
            })),
        )
        .unwrap();

    assert_eq!(budget["plannedExpenses"][0]["plannedCentavos"], 200_000);
    assert_eq!(budget["plannedExpenses"][1]["plannedCentavos"], 600_000);
}

#[test]
fn new_dates_count_exactly_the_entries_on_them() {
    let folder = TempDir::new().unwrap();
    let app = open_with_entries(folder.path());
    let id = app.create_budget(budget_input(json!({}))).unwrap()["id"].clone();

    for (start_date, end_date, spent) in [
        ("2026-12-02", "2026-12-31", 0),
        ("2026-11-01", "2026-11-30", 0),
        ("2026-12-01", "2026-12-01", 1_250),
    ] {
        let dates = json!({ "startDate": start_date, "endDate": end_date });
        let budget = app.update_budget(&id, budget_input(dates)).unwrap();

        assert_eq!(budget["spentCentavos"], spent, "{start_date} to {end_date}");
    }
}

#[test]
fn a_copy_leaves_the_original_as_it_was() {
    let folder = TempDir::new().unwrap();
    let app = open_with_entries(folder.path());
    let original = app.create_budget(budget_input(json!({}))).unwrap();
    let next = &original["nextRange"];

    let copy = app
        .create_budget(budget_input(json!({
            "startDate": next["startDate"],
            "endDate": next["endDate"],
            "plannedExpenses": [{ "category": "food", "amount": "5,000" }],
        })))
        .unwrap();

    assert_eq!(copy["startDate"], "2027-01-01");
    assert_eq!(copy["endDate"], "2027-01-31");
    assert_eq!(copy["plannedCentavos"], 500_000);
    assert_eq!(copy["spentCentavos"], 0);
    let listed = list_budgets(&app);
    assert_eq!(listed.as_array().unwrap().len(), 2);
    assert!(listed.as_array().unwrap().contains(&original));
}

#[test]
fn deleting_a_budget_changes_nothing_else() {
    let folder = TempDir::new().unwrap();
    let app = open_with_entries(folder.path());
    let kept = app.create_budget(budget_input(json!({}))).unwrap();
    let id = app.create_budget(budget_input(json!({}))).unwrap()["id"].clone();
    let everything_else = read_all_but_budgets(&app);

    assert_eq!(app.delete_budget(&id).unwrap(), Value::Null);

    assert_eq!(list_budgets(&app), json!([kept]));
    assert_eq!(read_all_but_budgets(&app), everything_else);
    let planned_count: u32 = Connection::open(folder.path().join("pocket.db"))
        .unwrap()
        .query_row("SELECT COUNT(*) FROM planned_expenses", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(planned_count, 2);
}

#[test]
fn a_budget_that_another_window_has_deleted_can_be_neither_edited_nor_deleted() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    let other_window = TestApp::open(folder.path());
    let id = app.create_budget(budget_input(json!({}))).unwrap()["id"].clone();
    other_window.delete_budget(&id).unwrap();

    assert_eq!(
        app.update_budget(&id, budget_input(json!({}))),
        Err(budget_not_found())
    );
    assert_eq!(app.delete_budget(&id), Err(budget_not_found()));
    assert_eq!(list_budgets(&app), json!([]));
}

#[test]
fn a_refused_edit_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = open_with_entries(folder.path());
    let id = app.create_budget(budget_input(json!({}))).unwrap()["id"].clone();
    let before = app.get_overview(100);

    let error = app
        .update_budget(
            &id,
            budget_input(json!({ "name": "New", "endDate": "2026-11-30" })),
        )
        .unwrap_err();

    assert_eq!(
        error["fields"],
        json!([{ "field": "endDate", "message": "The end date cannot be before the start date." }])
    );
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn a_change_that_cannot_be_stored_leaves_the_budget_as_it_was() {
    for (kind, table, is_edit) in [
        ("UPDATE", "budgets", true),
        ("DELETE", "planned_expenses", true),
        ("INSERT", "planned_expenses", true),
        ("DELETE", "budgets", false),
        ("DELETE", "planned_expenses", false),
    ] {
        let folder = TempDir::new().unwrap();
        let app = open_with_entries(folder.path());
        let id = app.create_budget(budget_input(json!({}))).unwrap()["id"].clone();
        let before = app.get_overview(100);
        refuse_changes(folder.path(), kind, table);

        let result = if is_edit {
            app.update_budget(&id, budget_input(json!({ "name": "New" })))
        } else {
            app.delete_budget(&id)
        };

        assert_eq!(result.unwrap_err()["kind"], "storage", "{kind} {table}");
        assert_eq!(app.get_overview(100), before, "{kind} {table}");
    }
}

#[test]
fn the_preview_needs_no_database_and_never_fails() {
    let folder = TempDir::new().unwrap();
    // A folder with the file's name cannot be opened as a database
    fs::create_dir(folder.path().join("pocket.db")).unwrap();
    let app = TestApp::open(folder.path());

    assert_eq!(
        app.preview_budget(budget_input(json!({}))).unwrap(),
        json!({ "dayCount": 31, "plannedCentavos": 800_000, "leftToPlanCentavos": 1_200_000 })
    );
    assert_eq!(
        app.preview_budget(json!({
            "name": "",
            "startDate": "incomplete",
            "endDate": "",
            "expectedIncome": "x",
            "plannedExpenses": [],
        }))
        .unwrap(),
        json!({ "dayCount": null, "plannedCentavos": 0, "leftToPlanCentavos": null })
    );
}

#[test]
fn no_name_or_amount_is_written_to_the_output() {
    let text = read_output_of(
        "a_new_budget_is_listed_with_everything_that_was_entered_and_survives_a_restart",
    );

    for secret in ["Christmas", "20,000", "2000000", "6,000", "600000"] {
        assert!(!text.contains(secret), "{text}");
    }
}
