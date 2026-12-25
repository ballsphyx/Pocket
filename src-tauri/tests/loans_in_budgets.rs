//! Loans as planned expenses in budgets, through the commands.

mod common;

use std::path::Path;

use chrono::{Days, Local, Months, NaiveDate};
use common::{
    ACCOUNT_ID, Random, TestApp, borrowed_input, budget_input, day_from_today, insert_account,
    insert_budget, insert_income, insert_loan, insert_loan_entry, installment_input, lent_input,
};
use rusqlite::Connection;
use serde_json::{Value, json};
use tempfile::TempDir;

const JANUARY: (&str, &str) = ("2027-01-01", "2027-01-31");

/// The form's values for a budget for these dates that plans these amounts.
fn plan((start, end): (&str, &str), planned: &[(&str, &str)]) -> Value {
    let rows: Vec<Value> = planned
        .iter()
        .map(|(category, amount)| json!({ "category": category, "amount": amount }))
        .collect();
    budget_input(json!({ "startDate": start, "endDate": end, "plannedExpenses": rows }))
}

fn find_budget(app: &TestApp, id: &Value) -> Value {
    let overview = app.get_overview(1);
    let mut budgets = overview["budgets"].as_array().unwrap().iter();
    budgets.find(|budget| budget["id"] == *id).unwrap().clone()
}

/// Each planned expense with what is planned and spent.
fn list_planned(budget: &Value) -> Vec<(&str, &str, i64, i64)> {
    budget["plannedExpenses"]
        .as_array()
        .unwrap()
        .iter()
        .map(|planned| {
            (
                planned["category"].as_str().unwrap(),
                planned["label"].as_str().unwrap(),
                planned["plannedCentavos"].as_i64().unwrap(),
                planned["spentCentavos"].as_i64().unwrap(),
            )
        })
        .collect()
}

fn due(id: i64, label: &str, centavos: i64) -> Value {
    json!({ "category": format!("loan-{id}"), "label": label, "dueCentavos": centavos })
}

/// Everything that a budget must never change.
fn read_accounts_and_loans(app: &TestApp) -> [Value; 4] {
    let overview = app.get_overview(100);
    ["accounts", "loans", "entries", "balanceCentavos"].map(|field| overview[field].clone())
}

fn run_sql(data_folder: &Path, sql: &str) {
    Connection::open(data_folder.join("pocket.db"))
        .unwrap()
        .execute_batch(sql)
        .unwrap();
}

/// Story 3, scenarios 1, 7, and 8
#[test]
fn a_loan_is_due_in_a_range_and_pointed_out_until_it_is_planned() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let january = app
        .create_budget(plan(JANUARY, &[("food", "1,000")]))
        .unwrap();
    assert_eq!(january["dueNotPlanned"], json!([]));
    assert_eq!(app.list_due_loans(JANUARY.0, JANUARY.1), json!([]));

    let loan = app.create_loan(installment_input(json!({}))).unwrap();
    let id = loan["id"].as_i64().unwrap();
    let expected = json!([due(id, "Home Credit", 150_000)]);
    assert_eq!(app.list_due_loans(JANUARY.0, JANUARY.1), expected);

    let pointed_out = find_budget(&app, &january["id"]);
    assert_eq!(pointed_out["dueNotPlanned"], expected);
    let mut without_loan = pointed_out.clone();
    for field in ["dueNotPlanned", "nextDueLoans"] {
        without_loan[field] = json!([]);
    }
    assert_eq!(without_loan, january, "nothing else of it changes");

    let key = format!("loan-{id}");
    let updated = app
        .update_budget(
            &january["id"],
            plan(JANUARY, &[(&key, "1,500"), ("food", "1,000")]),
        )
        .unwrap();
    assert_eq!(updated["dueNotPlanned"], json!([]));
    assert_eq!(updated["plannedCentavos"], 250_000);
    assert_eq!(
        list_planned(&updated),
        [
            ("food", "Food", 100_000, 0),
            (key.as_str(), "Home Credit", 150_000, 0)
        ]
    );

    // Planned with less than what is due
    let updated = app
        .update_budget(&january["id"], plan(JANUARY, &[(&key, "1")]))
        .unwrap();
    assert_eq!(updated["dueNotPlanned"], json!([]));
}

#[test]
fn nothing_is_due_in_dates_that_are_not_valid_or_not_in_order() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    app.create_loan(installment_input(json!({}))).unwrap();

    for (start, end) in [
        ("", ""),
        ("2027-01-15", ""),
        ("", "2027-01-15"),
        ("2027-01-31", "2027-01-01"),
        ("2027-02-30", "2027-03-31"),
        ("January", "2027-01-31"),
        ("1899-12-31", "2027-01-31"),
    ] {
        assert_eq!(app.list_due_loans(start, end), json!([]), "{start} {end}");
    }
    assert_ne!(app.list_due_loans("2027-01-15", "2027-01-15"), json!([]));
}

/// Story 3, scenarios 5 and 6, and payments that were due in another budget
#[test]
fn a_payment_counts_on_its_own_day_in_every_budget_with_that_day() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let loan = app
        .create_loan(installment_input(
            json!({ "amount": "15", "nextDueDate": day_from_today(40) }),
        ))
        .unwrap();
    let key = format!("loan-{}", loan["id"]);
    let days = [-3, 0, 30, 60].map(day_from_today);
    let create = |start: &str, end: &str, planned: &[(&str, &str)]| {
        app.create_budget(plan((start, end), planned)).unwrap()["id"].clone()
    };
    let planned = create(&days[0], &days[1], &[(&key, "15")]);
    let overlapping = create(&days[1], &days[2], &[("food", "5"), (&key, "10")]);
    let not_planned = create(&days[1], &days[1], &[("food", "5")]);
    let when_due = create(&day_from_today(31), &days[3], &[(&key, "15")]);

    let payment = app.pay(&loan["id"], ACCOUNT_ID, "").unwrap();

    let read = |id: &Value| {
        let budget = find_budget(&app, id);
        ["spentCentavos", "notPlannedCentavos", "remainingCentavos"]
            .map(|field| budget[field].as_i64().unwrap())
    };
    assert_eq!(read(&planned), [1_500, 0, 1_998_500]);
    assert_eq!(read(&overlapping), [1_500, 0, 1_998_500]);
    assert_eq!(read(&not_planned), [1_500, 1_500, 1_998_500]);
    assert_eq!(read(&when_due), [0, 0, 2_000_000]);
    let budget = find_budget(&app, &overlapping);
    assert_eq!(budget["plannedExpenses"][1]["leftCentavos"], -500);
    assert_eq!(budget["mostUsedCategories"], json!([key, "food"]));

    app.delete_entry(&payment["id"]).unwrap_err();
    for id in [&planned, &overlapping, &not_planned] {
        assert_eq!(read(id)[0], 1_500, "only the Loans page deletes a payment");
    }
}

/// Story 3, scenario 9, and FR-025
#[test]
fn borrowing_lending_and_being_paid_back_change_no_budget() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let today = day_from_today(0);
    let budget = app
        .create_budget(plan((&today, &today), &[("food", "5")]))
        .unwrap();

    app.create_loan(borrowed_input(json!({}))).unwrap();
    let lent = app.create_loan(lent_input(json!({}))).unwrap();
    app.pay(&lent["id"], ACCOUNT_ID, "200").unwrap();

    assert_eq!(find_budget(&app, &budget["id"]), budget);
}

#[test]
fn budgets_with_loans_are_copied_replaced_and_there_after_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let weekly = json!({ "amount": "200", "interval": "weekly", "nextDueDate": "2027-01-04" });
    let first = app.create_loan(installment_input(weekly)).unwrap();
    let second = app.create_loan(borrowed_input(json!({}))).unwrap();
    let [first_key, second_key] = [&first, &second].map(|loan| format!("loan-{}", loan["id"]));
    let before = read_accounts_and_loans(&app);

    let budget = app
        .create_budget(plan(
            JANUARY,
            &[(&second_key, "1,000"), ("other", "1"), (&first_key, "800")],
        ))
        .unwrap();
    assert_eq!(
        list_planned(&budget),
        [
            ("other", "Other", 100, 0),
            (first_key.as_str(), "Home Credit", 80_000, 0),
            (second_key.as_str(), "Ana's debt", 100_000, 0),
        ]
    );
    assert_eq!(budget["plannedCentavos"], 180_100);
    assert_eq!(
        budget["nextRange"],
        json!({ "startDate": "2027-02-01", "endDate": "2027-02-28" })
    );
    assert_eq!(
        budget["nextDueLoans"],
        json!([due(first["id"].as_i64().unwrap(), "Home Credit", 80_000)])
    );

    app.update_budget(&budget["id"], plan(JANUARY, &[(&second_key, "2")]))
        .unwrap();
    let overview = app.get_overview(100);
    drop(app);
    let app = TestApp::open(folder.path());
    assert_eq!(app.get_overview(100), overview);
    assert_eq!(
        list_planned(&overview["budgets"][0]),
        [(second_key.as_str(), "Ana's debt", 200, 0)]
    );

    app.delete_budget(&budget["id"]).unwrap();
    assert_eq!(app.get_overview(1)["budgets"], json!([]));
    assert_eq!(read_accounts_and_loans(&app), before);
}

#[test]
fn only_loans_that_are_owed_can_be_planned() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let lent = app.create_loan(lent_input(json!({}))).unwrap();
    let paid = app
        .create_loan(borrowed_input(json!({ "amount": "10" })))
        .unwrap();
    let paid_key = format!("loan-{}", paid["id"]);
    let budget = app
        .create_budget(plan(JANUARY, &[(&paid_key, "10")]))
        .unwrap();
    app.pay(&paid["id"], ACCOUNT_ID, "10").unwrap();
    let before = app.get_overview(100);

    for key in [
        format!("loan-{}", lent["id"]),
        paid_key.clone(),
        "loan-99".to_owned(),
    ] {
        let error = app
            .create_budget(plan(JANUARY, &[("food", "1"), (&key, "1")]))
            .unwrap_err();
        assert_eq!(
            error,
            json!({
                "kind": "validation",
                "fields": [
                    { "field": "plannedCategory", "index": 1, "message": "Choose a category." },
                ],
            }),
            "{key}"
        );
    }
    assert_eq!(app.get_overview(100), before);

    // It is in this budget already
    let updated = app
        .update_budget(&budget["id"], plan(JANUARY, &[(&paid_key, "20")]))
        .unwrap();
    assert_eq!(
        list_planned(&updated),
        [(paid_key.as_str(), "Ana's debt", 2_000, 0)]
    );
    // And cannot come back once it is not
    app.update_budget(&budget["id"], plan(JANUARY, &[("food", "1")]))
        .unwrap();
    app.update_budget(&budget["id"], plan(JANUARY, &[(&paid_key, "20")]))
        .unwrap_err();
}

#[test]
fn a_renamed_loan_has_its_new_name_in_budgets() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let id = &app.create_loan(borrowed_input(json!({}))).unwrap()["id"];
    let key = format!("loan-{id}");
    let budget = app
        .create_budget(plan(JANUARY, &[(&key, "1,000")]))
        .unwrap();

    app.rename_loan(id, "Anna").unwrap();

    assert_eq!(
        list_planned(&find_budget(&app, &budget["id"])),
        [(key.as_str(), "Anna's debt", 100_000, 0)]
    );
}

/// FR-038
#[test]
fn deleting_a_payment_or_loan_changes_what_is_spent_but_not_what_is_planned() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let second = json!({ "amount": "20" });
    let loan = app.create_loan(borrowed_input(json!({}))).unwrap();
    let other = app.create_loan(borrowed_input(second)).unwrap();
    let id = &loan["id"];
    let key = format!("loan-{id}");
    let today = day_from_today(0);
    let budget = app
        .create_budget(plan((&today, &today), &[("food", "1"), (&key, "1,000")]))
        .unwrap();
    let first = app.pay(id, ACCOUNT_ID, "100").unwrap();
    app.pay(id, ACCOUNT_ID, "50").unwrap();
    let read = || find_budget(&app, &budget["id"]);
    let label = read()["plannedExpenses"][1]["label"]
        .as_str()
        .unwrap()
        .to_owned();
    // Both are Ana's, so the label also has the total and date
    assert!(label.starts_with("Ana's debt (₱3,000.00, "), "{label}");
    assert_eq!(read()["spentCentavos"], 15_000);

    app.delete_payment(&first["id"]).unwrap();
    assert_eq!(read()["spentCentavos"], 5_000);
    assert_eq!(list_planned(&read())[1].3, 5_000);

    app.delete_loan(id).unwrap();
    let deleted_label = format!("{label} (deleted)");
    let expected = [
        ("food", "Food", 100, 0),
        (key.as_str(), deleted_label.as_str(), 100_000, 0),
    ];
    assert_eq!(list_planned(&read()), expected);
    assert_eq!(read()["spentCentavos"], 0);
    assert_eq!(read()["plannedExpenses"][1]["isLoanDeleted"], true);
    // The other one is now the only one, but that changes nothing here
    let other_label = &app.find_loan(&other["id"])["budgetCategory"]["label"];
    assert_eq!(other_label, "Ana's debt");

    let edited = app
        .update_budget(
            &budget["id"],
            plan((&today, &today), &[("food", "1"), (&key, "1,000")]),
        )
        .unwrap();
    assert_eq!(list_planned(&edited), expected);
    // A copy starts with what can be planned in a new budget, and this cannot
    app.create_budget(plan((&today, &today), &[(&key, "1,000")]))
        .unwrap_err();
    assert_eq!(edited["nextDueLoans"], json!([]));
}

/// The rows are as they are after a loan was deleted.
#[test]
fn a_deleted_loan_keeps_its_place_and_name_when_the_budget_is_edited() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let id = insert_budget(folder.path(), JANUARY, 100_000, &[("food", 5_000)]);
    run_sql(
        folder.path(),
        &format!("INSERT INTO planned_loans VALUES ({id}, 40, 'Ana''s debt', 7000)"),
    );
    let expected = [
        ("food", "Food", 5_000, 0),
        ("loan-40", "Ana's debt (deleted)", 7_000, 0),
    ];
    let budget = find_budget(&app, &json!(id));
    assert_eq!(list_planned(&budget), expected);
    let is_deleted =
        |budget: &Value, index: usize| budget["plannedExpenses"][index]["isLoanDeleted"].clone();
    assert_eq!(
        [0, 1].map(|index| is_deleted(&budget, index)),
        [false, true]
    );

    for _ in 0..2 {
        let budget = app
            .update_budget(
                &json!(id),
                plan(JANUARY, &[("loan-40", "70"), ("food", "50")]),
            )
            .unwrap();
        assert_eq!(list_planned(&budget), expected);
        assert_eq!(is_deleted(&budget, 1), true);
    }
    app.create_budget(plan(JANUARY, &[("loan-40", "70")]))
        .unwrap_err();
}

#[test]
fn a_loan_that_cannot_be_planned_leaves_the_budget_as_it_was() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let loan = app.create_loan(installment_input(json!({}))).unwrap();
    let key = format!("loan-{}", loan["id"]);
    let budget = app
        .create_budget(plan(JANUARY, &[("food", "1"), (&key, "2")]))
        .unwrap();
    let before = app.get_overview(100);
    run_sql(
        folder.path(),
        "CREATE TRIGGER refuse BEFORE INSERT ON planned_loans
         BEGIN SELECT RAISE(ABORT, 'refused'); END;",
    );

    app.create_budget(plan(JANUARY, &[("health", "1"), (&key, "2")]))
        .unwrap_err();
    app.update_budget(
        &budget["id"],
        plan(JANUARY, &[("health", "1"), (&key, "3")]),
    )
    .unwrap_err();

    assert_eq!(app.get_overview(100), before);
}

/// What the test itself knows about a loan that the user owes.
struct KnownLoan {
    id: i64,
    label: String,
    /// The payments that are not made yet.
    unpaid: Vec<(NaiveDate, i64)>,
}

/// So many intervals after a day.
fn add_intervals(start: NaiveDate, interval: &str, count: u32) -> NaiveDate {
    match interval {
        "daily" => start + Days::new(count.into()),
        "weekly" => start + Days::new(7 * u64::from(count)),
        "monthly" => start + Months::new(count),
        _ => start + Months::new(12 * count),
    }
}

/// Adds a loan with some payments, and returns what is known about it, or none when nothing of it can be due.
fn insert_random_loan(folder: &Path, random: &mut Random, today: NaiveDate) -> Option<KnownLoan> {
    let interval = *random.pick(&["daily", "weekly", "monthly", "yearly"]);
    let payment_count = 1 + random.below(30) as u32;
    let start = today - Days::new(120) + Days::new(random.below(120));
    let centavos = 1_000 + random.below(1_000_000) as i64;
    let account_date = format!("{ACCOUNT_ID}, '{start}'");
    let name = format!("Lender {}", random.below(u64::MAX));
    match random.below(5) {
        0 => {
            let columns = format!("{account_date}, NULL, 0, NULL, NULL");
            let kind = *random.pick(&["lent", "borrowed"]);
            insert_loan(folder, kind, &name, centavos, &columns);
            None
        }
        1..=2 => {
            let paid_before = random.below(payment_count.into()) as u32;
            let left = payment_count - paid_before;
            let paid = random.below(u64::from(left) + 1) as u32;
            let columns =
                format!("NULL, NULL, {payment_count}, {paid_before}, '{start}', '{interval}'");
            let id = insert_loan(folder, "installment", &name, centavos, &columns);
            for _ in 0..paid {
                insert_loan_entry(
                    folder,
                    "payment",
                    id,
                    ACCOUNT_ID,
                    centavos,
                    "2020-01-01T08:00",
                );
            }
            Some(KnownLoan {
                id,
                label: name,
                unpaid: (paid..left)
                    .map(|index| (add_intervals(start, interval, index), centavos))
                    .collect(),
            })
        }
        _ => {
            let paid = random.below(u64::from(payment_count) + 1) as u32;
            let regular = centavos / i64::from(payment_count);
            let amount_of = |index: u32| {
                if index + 1 == payment_count {
                    centavos - regular * i64::from(payment_count - 1)
                } else {
                    regular
                }
            };
            let columns = format!("{account_date}, {payment_count}, 0, NULL, '{interval}'");
            let id = insert_loan(folder, "borrowed", &name, centavos, &columns);
            for index in 0..paid {
                let at = format!("{today}T00:00");
                insert_loan_entry(folder, "payment", id, ACCOUNT_ID, amount_of(index), &at);
            }
            Some(KnownLoan {
                id,
                label: format!("{name}'s debt"),
                unpaid: (paid..payment_count)
                    .map(|index| (add_intervals(start, interval, index + 1), amount_of(index)))
                    .collect(),
            })
        }
    }
}

fn list_expected(loans: &[KnownLoan], start: NaiveDate, end: NaiveDate) -> Vec<Value> {
    loans
        .iter()
        .filter_map(|loan| {
            let centavos: i64 = loan
                .unpaid
                .iter()
                .filter(|(day, _)| (start..=end).contains(day))
                .map(|(_, centavos)| centavos)
                .sum();
            (centavos > 0).then(|| due(loan.id, &loan.label, centavos))
        })
        .collect()
}

/// SC-005
#[test]
fn exactly_what_is_due_is_offered_for_random_loans_and_dates() {
    const START_VALUE: u64 = 0x5EED_0006;
    let mut random = Random(START_VALUE);
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_account(folder.path(), "GCash", "eWallet");
    insert_income(folder.path(), ACCOUNT_ID, 99_999_999_999);
    let today = Local::now().date_naive();
    let loans: Vec<KnownLoan> = (0..60)
        .filter_map(|_| insert_random_loan(folder.path(), &mut random, today))
        .collect();
    let read_day = |value: &Value| value.as_str().unwrap().parse::<NaiveDate>().unwrap();

    for preset in app.get_overview(1)["budgetPresets"].as_array().unwrap() {
        let [start, end] = ["startDate", "endDate"].map(|field| read_day(&preset[field]));
        assert_eq!(preset["dueLoans"], json!(list_expected(&loans, start, end)));
    }

    let before = read_accounts_and_loans(&app);
    let mut found = 0;
    for number in 0..200 {
        let context = format!("range {number} from {START_VALUE:#x}");
        let start = today - Days::new(150) + Days::new(random.below(500));
        let end = start + Days::new(random.below(90));
        let expected = list_expected(&loans, start, end);
        found += expected.len();
        let range = (start.to_string(), end.to_string());
        assert_eq!(
            app.list_due_loans(&range.0, &range.1),
            json!(expected),
            "{context}"
        );

        // One of the loans that are due is planned, and the others are pointed out
        let planned = (!expected.is_empty()).then(|| random.pick(&expected).clone());
        let mut rows = vec![("food", "1")];
        rows.extend(
            planned
                .iter()
                .map(|loan| (loan["category"].as_str().unwrap(), "1")),
        );
        let budget = app
            .create_budget(plan((&range.0, &range.1), &rows))
            .unwrap();
        let not_planned: Vec<&Value> = expected
            .iter()
            .filter(|loan| end >= today && Some(*loan) != planned.as_ref())
            .collect();
        assert_eq!(budget["dueNotPlanned"], json!(not_planned), "{context}");
        let [next_start, next_end] =
            ["startDate", "endDate"].map(|field| read_day(&budget["nextRange"][field]));
        assert_eq!(
            budget["nextDueLoans"],
            json!(list_expected(&loans, next_start, next_end)),
            "{context}"
        );
    }
    assert!(found > 500, "{found}");
    assert_eq!(read_accounts_and_loans(&app), before);
}
