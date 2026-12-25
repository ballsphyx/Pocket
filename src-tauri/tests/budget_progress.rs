//! How budgets are going, as every page gets it.

mod common;

use std::collections::BTreeMap;

use chrono::{Days, Local, NaiveDate};
use common::{
    ACCOUNT_ID, OPENING_CENTAVOS, Random, TestApp, expense_input, insert_account,
    insert_adjustment, insert_budget, insert_income, insert_loan, read_output_of,
};
use serde_json::{Value, json};
use tempfile::TempDir;

const NOVEMBER: (&str, &str) = ("2026-11-01", "2026-11-30");

/// The budget with this ID, as the pages get it.
fn find_budget(app: &TestApp, id: i64) -> Value {
    app.get_overview(1)["budgets"]
        .as_array()
        .unwrap()
        .iter()
        .find(|budget| budget["id"] == id)
        .cloned()
        .unwrap()
}

/// What is spent in total, received, and not planned.
fn read_totals(app: &TestApp, id: i64) -> [i64; 3] {
    let budget = find_budget(app, id);
    ["spentCentavos", "receivedCentavos", "notPlannedCentavos"]
        .map(|field| budget[field].as_i64().unwrap())
}

fn log(app: &TestApp, replacements: Value) -> Value {
    app.create_entry(expense_input(replacements)).unwrap()
}

#[test]
fn exactly_the_entries_from_the_first_to_the_last_minute_count() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let id = insert_budget(folder.path(), NOVEMBER, 100_000, &[("food", 5_000)]);

    for (date, time, amount) in [
        ("2026-10-31", "23:59", "1"),
        ("2026-11-01", "00:00", "2"),
        ("2026-11-30", "23:59", "4"),
        ("2026-12-01", "00:00", "8"),
    ] {
        log(
            &app,
            json!({ "date": date, "time": time, "amount": amount }),
        );
    }

    assert_eq!(read_totals(&app, id), [600, 0, 0]);
    let budget = find_budget(&app, id);
    assert_eq!(budget["dayCount"], 30);
    assert_eq!(budget["plannedCentavos"], 5_000);
    assert_eq!(budget["remainingCentavos"], 99_400);
    assert_eq!(
        budget["plannedExpenses"],
        json!([{
            "category": "food", "label": "Food", "isLoanDeleted": false, "plannedCentavos": 5_000, "spentCentavos": 600, "leftCentavos": 4_400,
        }])
    );
}

#[test]
fn every_account_counts_but_transfers_and_balance_adjustments_do_not() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let other_id = insert_account(folder.path(), "GCash", "eWallet");
    let id = insert_budget(folder.path(), NOVEMBER, 100_000, &[("food", 5_000)]);
    let on_a_day = |mut values: Value| {
        values["date"] = json!("2026-11-10");
        values["time"] = json!("08:00");
        log(&app, values)
    };

    on_a_day(
        json!({ "entryType": "income", "category": "gifts", "amount": "50", "accountId": other_id }),
    );
    on_a_day(json!({ "amount": "10" }));
    on_a_day(json!({ "amount": "20", "accountId": other_id }));
    let before = find_budget(&app, id);
    on_a_day(json!({
        "entryType": "transfer", "category": null, "amount": "30", "toAccountId": other_id,
    }));
    for centavos in [-700, 900] {
        insert_adjustment(folder.path(), ACCOUNT_ID, centavos, "2026-11-10T08:00");
    }

    assert_eq!(read_totals(&app, id), [3_000, 5_000, 0]);
    assert_eq!(find_budget(&app, id), before);
}

#[test]
fn an_expense_above_a_budget_is_accepted() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let id = insert_budget(folder.path(), NOVEMBER, 10_000, &[("food", 5_000)]);

    log(
        &app,
        json!({ "amount": "150", "date": "2026-11-10", "time": "08:00" }),
    );

    let budget = find_budget(&app, id);
    assert_eq!(budget["remainingCentavos"], -5_000);
    assert_eq!(budget["plannedExpenses"][0]["leftCentavos"], -10_000);
}

#[test]
fn a_changed_entry_changes_every_budget_that_it_was_or_is_in() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let planned = [("food", 5_000)];
    let november = insert_budget(folder.path(), NOVEMBER, 100_000, &planned);
    let trip = insert_budget(
        folder.path(),
        ("2026-11-10", "2026-12-05"),
        50_000,
        &planned,
    );
    let read_both = || [november, trip].map(|id| read_totals(&app, id));
    let input = |replacements: Value| {
        let mut input = expense_input(json!({ "date": "2026-11-12", "time": "08:00" }));
        for (field, value) in replacements.as_object().unwrap() {
            input[field] = value.clone();
        }
        input
    };

    let entry = app.create_entry(input(json!({}))).unwrap();
    assert_eq!(read_both(), [[1_250, 0, 0], [1_250, 0, 0]]);

    for (replacements, expected) in [
        (json!({ "amount": "20" }), [[2_000, 0, 0], [2_000, 0, 0]]),
        (json!({ "date": "2026-11-09" }), [[1_250, 0, 0], [0, 0, 0]]),
        (json!({ "date": "2026-12-05" }), [[0, 0, 0], [1_250, 0, 0]]),
        (
            json!({ "category": "health" }),
            [[1_250, 0, 1_250], [1_250, 0, 1_250]],
        ),
        (
            json!({ "entryType": "income", "category": "salary" }),
            [[0, 1_250, 0], [0, 1_250, 0]],
        ),
    ] {
        app.update_entry(&entry["id"], input(replacements.clone()))
            .unwrap();
        assert_eq!(read_both(), expected, "after {replacements}");
    }

    app.delete_entry(&entry["id"]).unwrap();
    assert_eq!(read_both(), [[0, 0, 0], [0, 0, 0]]);
}

/// Story 2, scenario 9
#[test]
fn a_budget_takes_only_from_its_expected_income_and_not_from_the_balance() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let on_a_day = |category: &str, amount: &str| {
        log(
            &app,
            json!({
                "category": category, "amount": amount, "date": "2026-11-10", "time": "08:00",
            }),
        );
    };
    insert_adjustment(
        folder.path(),
        ACCOUNT_ID,
        80_000 - OPENING_CENTAVOS,
        "2026-11-01T08:00",
    );
    let id = insert_budget(folder.path(), NOVEMBER, 60_000, &[("food", 40_000)]);

    on_a_day("food", "300");
    on_a_day("health", "200");

    assert_eq!(app.get_overview(1)["balanceCentavos"], 30_000);
    let budget = find_budget(&app, id);
    assert_eq!(budget["remainingCentavos"], 10_000);
    assert_eq!(budget["notPlannedCentavos"], 20_000);
    assert_eq!(budget["plannedExpenses"][0]["leftCentavos"], 10_000);
}

#[test]
fn budgets_and_presets_are_worked_out_for_today() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let today = Local::now().date_naive();
    let in_days = |days: u64| (today + Days::new(days)).to_string();
    let days_ago = |days: u64| (today - Days::new(days)).to_string();
    let planned = [("transport", 100), ("food", 100)];
    let insert =
        |start: String, end: String| insert_budget(folder.path(), (&start, &end), 100, &planned);
    let ended = insert(days_ago(5), days_ago(1));
    let upcoming = insert(in_days(1), in_days(5));
    let current = insert(days_ago(5), in_days(1));
    let ends_today = insert(days_ago(5), in_days(0));

    let overview = app.get_overview(1);

    assert_eq!(overview["today"], today.to_string());
    let listed: Vec<Value> = overview["budgets"]
        .as_array()
        .unwrap()
        .iter()
        .map(|budget| json!([budget["id"], budget["status"], budget["daysLeft"]]))
        .collect();
    assert_eq!(
        listed,
        [
            json!([ends_today, "current", 1]),
            json!([current, "current", 2]),
            json!([upcoming, "upcoming", null]),
            json!([ended, "ended", null]),
        ]
    );
    // In the order of the categories, not in the one in which they were added
    let categories = overview["budgets"][0]["plannedExpenses"]
        .as_array()
        .unwrap();
    assert_eq!(categories[0]["category"], "food");
    assert_eq!(categories[1]["category"], "transport");

    let presets = overview["budgetPresets"].as_array().unwrap();
    let keys: Vec<&Value> = presets.iter().map(|preset| &preset["key"]).collect();
    assert_eq!(keys, ["week", "halfMonth", "month", "year"]);
    assert_eq!(
        presets[0],
        json!({
            "key": "week", "startDate": in_days(0), "endDate": in_days(6), "dueLoans": [],
        })
    );
}

#[test]
fn everything_is_the_same_after_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    insert_budget(folder.path(), NOVEMBER, 100_000, &[("food", 5_000)]);
    log(&app, json!({ "date": "2026-11-10", "time": "08:00" }));
    let before = app.get_overview(1);
    assert_eq!(before["budgets"][0]["spentCentavos"], 1_250);
    drop(app);

    assert_eq!(TestApp::open(folder.path()).get_overview(1), before);
}

#[test]
fn no_name_or_amount_is_written_to_the_output() {
    let text =
        read_output_of("a_budget_takes_only_from_its_expected_income_and_not_from_the_balance");

    for secret in ["December", "60000", "40000", "20000", "600.00"] {
        assert!(!text.contains(secret), "{text}");
    }
}

/// The loans that the random changes pay. The app gives them these IDs, because they are the first ones.
const LOANS: [&str; 3] = ["loan-1", "loan-2", "loan-3"];

/// Everything that can be planned, in display order.
const PLANNABLE: [&str; 12] = [
    "food",
    "transport",
    "housing",
    "utilities",
    "health",
    "shopping",
    "entertainment",
    "education",
    "other",
    LOANS[0],
    LOANS[1],
    LOANS[2],
];

/// What the test itself knows about a saved entry. Transfers and balance adjustments have no category, and a
/// payment has its loan.
struct SavedEntry {
    day: NaiveDate,
    /// The category and whether it is income.
    category: Option<(&'static str, bool)>,
    centavos: i64,
}

struct SavedBudget {
    start: NaiveDate,
    end: NaiveDate,
    income: i64,
    /// The planned centavos for each of `PLANNABLE`.
    planned: [Option<i64>; 12],
}

impl SavedBudget {
    /// With 1 to 12 categories and loans, and dates around `today`.
    fn random(random: &mut Random, today: NaiveDate) -> Self {
        let start = today - Days::new(40) + Days::new(random.below(50));
        let mut planned = [None; 12];
        for _ in 0..=random.below(15) {
            planned[random.below(12) as usize] = Some(random_centavos(random));
        }
        Self {
            start,
            end: start + Days::new(random.below(40)),
            income: random_centavos(random),
            planned,
        }
    }

    fn to_input(&self) -> Value {
        let planned: Vec<Value> = PLANNABLE
            .iter()
            .zip(self.planned)
            .filter_map(|(category, centavos)| {
                Some(json!({ "category": category, "amount": write_amount(centavos?) }))
            })
            .collect();
        json!({
            "name": "Random",
            "startDate": self.start.to_string(),
            "endDate": self.end.to_string(),
            "expectedIncome": write_amount(self.income),
            "plannedExpenses": planned,
        })
    }

    /// Everything that an overview says about it, worked out from every entry one by one.
    fn describe(&self, id: i64, entries: &BTreeMap<i64, SavedEntry>, today: NaiveDate) -> Value {
        let in_range: Vec<&SavedEntry> = entries
            .values()
            .filter(|entry| (self.start..=self.end).contains(&entry.day))
            .collect();
        let sum_of = |wanted: &dyn Fn(&str, bool) -> bool| -> i64 {
            in_range
                .iter()
                .filter(|entry| {
                    entry
                        .category
                        .is_some_and(|(category, is_income)| wanted(category, is_income))
                })
                .map(|entry| entry.centavos)
                .sum()
        };
        let spent = sum_of(&|_, is_income| !is_income);
        let progress: Vec<(&str, i64, i64)> = PLANNABLE
            .iter()
            .zip(self.planned)
            .filter_map(|(category, planned)| {
                let spent = sum_of(&|other, is_income| !is_income && other == *category);
                Some((*category, planned?, spent))
            })
            .collect();
        json!({
            "id": id,
            "spentCentavos": spent,
            "receivedCentavos": sum_of(&|_, is_income| is_income),
            "remainingCentavos": self.income - spent,
            "notPlannedCentavos": spent - progress.iter().map(|(_, _, spent)| spent).sum::<i64>(),
            "plannedCentavos": self.planned.iter().flatten().sum::<i64>(),
            "plannedExpenses": progress
                .iter()
                .map(|(category, planned, spent)| json!({
                    "category": category,
                    "label": describe_category(category),
                    "isLoanDeleted": false,
                    "plannedCentavos": planned,
                    "spentCentavos": spent,
                    "leftCentavos": planned - spent,
                }))
                .collect::<Vec<Value>>(),
            "mostUsedCategories": pick_most_used(progress),
            "status": match (self.start > today, self.end < today) {
                (true, _) => "upcoming",
                (_, true) => "ended",
                _ => "current",
            },
        })
    }

    /// Whether it is listed before another one.
    fn comes_before(&self, id: i64, other: &Self, other_id: i64, today: NaiveDate) -> bool {
        let group = |budget: &Self| match (budget.start > today, budget.end < today) {
            (true, _) => 1,
            (_, true) => 2,
            _ => 0,
        };
        if group(self) != group(other) {
            return group(self) < group(other);
        }
        let dates = match group(self) {
            0 => vec![(self.end, other.end), (other.start, self.start)],
            1 => vec![(self.start, other.start)],
            _ => vec![(other.end, self.end)],
        };
        for (first, second) in dates {
            if first != second {
                return first < second;
            }
        }
        id > other_id
    }
}

fn describe_category(key: &str) -> String {
    if LOANS.contains(&key) {
        return format!("Lender {key}");
    }
    let (first_letter, rest) = key.split_at(1);
    format!("{}{rest}", first_letter.to_uppercase())
}

/// Takes the one with the largest share spent four times.
fn pick_most_used(mut progress: Vec<(&str, i64, i64)>) -> Vec<&str> {
    let mut picked = Vec::new();
    while picked.len() < 4 && !progress.is_empty() {
        let mut best = 0;
        for index in 1..progress.len() {
            let (_, planned, spent) = progress[index];
            let (_, best_planned, best_spent) = progress[best];
            let share = i128::from(spent) * i128::from(best_planned);
            let best_share = i128::from(best_spent) * i128::from(planned);
            if share > best_share || (share == best_share && planned > best_planned) {
                best = index;
            }
        }
        picked.push(progress.remove(best).0);
    }
    picked
}

/// Records the next payment of a loan with due dates.
fn pay_on(app: &TestApp, loan: &str, account_id: i64, day: NaiveDate) -> Value {
    let id = json!(loan.trim_start_matches("loan-").parse::<i64>().unwrap());
    let input = json!({
        "amount": "",
        "accountId": account_id,
        "date": day.to_string(),
        "shownLeftCentavos": app.find_loan(&id)["leftCentavos"],
    });
    app.create_payment(&id, input).unwrap()
}

fn random_centavos(random: &mut Random) -> i64 {
    // Few enough different ones that ties happen
    (1 + random.below(20) as i64) * 1_000_050
}

fn write_amount(centavos: i64) -> String {
    format!("{}.{:02}", centavos / 100, centavos % 100)
}

fn assert_budgets(
    app: &TestApp,
    budgets: &BTreeMap<i64, SavedBudget>,
    entries: &BTreeMap<i64, SavedEntry>,
    today: NaiveDate,
    context: &str,
) {
    let mut expected_ids: Vec<i64> = budgets.keys().copied().collect();
    expected_ids.sort_by_key(|id| {
        budgets
            .iter()
            .filter(|(other_id, other)| other.comes_before(**other_id, &budgets[id], *id, today))
            .count()
    });

    let overview = app.get_overview(1);
    let listed = overview["budgets"].as_array().unwrap();
    let ids: Vec<i64> = listed
        .iter()
        .map(|budget| budget["id"].as_i64().unwrap())
        .collect();
    assert_eq!(ids, expected_ids, "{context}: the order");
    for budget in listed {
        let id = budget["id"].as_i64().unwrap();
        let expected = budgets[&id].describe(id, entries, today);
        for (field, value) in expected.as_object().unwrap() {
            assert_eq!(&budget[field], value, "{context}: {field} of {id}");
        }
    }
}

fn pick_id<T>(random: &mut Random, saved: &BTreeMap<i64, T>) -> Option<i64> {
    let ids: Vec<i64> = saved.keys().copied().collect();
    (!ids.is_empty()).then(|| *random.pick(&ids))
}

/// An entry or transfer between today and 60 days ago, with the form's values for it.
fn random_entry(random: &mut Random, today: NaiveDate, other_id: i64) -> (Value, SavedEntry) {
    let day = today - Days::new(1 + random.below(60));
    let centavos = random_centavos(random);
    let expense_category = *random.pick(&PLANNABLE[..9]);
    let income_category = *random.pick(&["salary", "gifts", "other"]);
    let (entry_type, category) = *random.pick(&[
        ("expense", Some((expense_category, false))),
        ("expense", Some((expense_category, false))),
        ("income", Some((income_category, true))),
    ]);
    let input = expense_input(json!({
        "entryType": entry_type,
        "category": category.map(|(category, _)| category),
        "amount": write_amount(centavos),
        "accountId": *random.pick(&[ACCOUNT_ID, other_id]),
        "date": day.to_string(),
        "time": *random.pick(&["00:00", "12:30", "23:59"]),
    }));
    let saved = SavedEntry {
        day,
        category,
        centavos,
    };
    (input, saved)
}

/// SC-003: whatever changes, every amount of every budget is what the entries on its days add up to.
#[test]
fn budgets_follow_1000_random_changes() {
    const START_VALUE: u64 = 0x5EED_0005;
    let mut random = Random(START_VALUE);
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let other_id = insert_account(folder.path(), "GCash", "eWallet");
    for account_id in [ACCOUNT_ID, other_id] {
        insert_income(folder.path(), account_id, 99_999_999_999);
    }
    for key in LOANS {
        let columns = "NULL, NULL, 3650, 0, '1900-01-01', 'daily'";
        let name = describe_category(key);
        let id = insert_loan(folder.path(), "installment", &name, 1_000_050, columns);
        assert_eq!(format!("loan-{id}"), key);
    }
    let today = Local::now().date_naive();
    let mut entries: BTreeMap<i64, SavedEntry> = BTreeMap::new();
    let mut budgets: BTreeMap<i64, SavedBudget> = BTreeMap::new();

    for number in 0..1_000 {
        let context = format!("change {number} from {START_VALUE:#x}");
        let edited_entry = pick_id(&mut random, &entries).filter(|id| match entries[id].category {
            // Payments cannot be edited
            Some((category, _)) => !LOANS.contains(&category),
            None => false,
        });
        let edited_budget = pick_id(&mut random, &budgets);
        match (random.below(14), edited_entry, edited_budget) {
            (12.., ..) => {
                let day = today - Days::new(random.below(60));
                let loan = *random.pick(&LOANS);
                let account_id = *random.pick(&[ACCOUNT_ID, other_id]);
                let payment = pay_on(&app, loan, account_id, day);
                let saved = SavedEntry {
                    day,
                    category: Some((loan, false)),
                    centavos: 1_000_050,
                };
                entries.insert(payment["id"].as_i64().unwrap(), saved);
            }
            (0..=3, ..) => {
                let (input, saved) = random_entry(&mut random, today, other_id);
                let entry = app.create_entry(input).unwrap();
                entries.insert(entry["id"].as_i64().unwrap(), saved);
            }
            (4..=5, Some(id), _) => {
                let (input, saved) = random_entry(&mut random, today, other_id);
                app.update_entry(&json!(id), input).unwrap();
                entries.insert(id, saved);
            }
            (6, Some(id), _) => {
                app.delete_entry(&json!(id)).unwrap();
                entries.remove(&id);
            }
            (7, ..) => {
                let day = today - Days::new(random.below(60) + 1);
                let entry = app
                    .create_entry(expense_input(json!({
                        "entryType": "transfer",
                        "category": null,
                        "toAccountId": other_id,
                        "date": day.to_string(),
                        "time": "08:00",
                    })))
                    .unwrap();
                let saved = SavedEntry {
                    day,
                    category: None,
                    centavos: 1_250,
                };
                entries.insert(entry["id"].as_i64().unwrap(), saved);
            }
            (8, ..) => {
                let day = format!("{}T08:00", today - Days::new(random.below(60)));
                insert_adjustment(folder.path(), ACCOUNT_ID, 700, &day);
            }
            (9, _, Some(id)) => {
                let budget = SavedBudget::random(&mut random, today);
                app.update_budget(&json!(id), budget.to_input()).unwrap();
                budgets.insert(id, budget);
            }
            (10, _, Some(id)) if budgets.len() > 5 => {
                app.delete_budget(&json!(id)).unwrap();
                budgets.remove(&id);
            }
            _ if budgets.len() < 12 => {
                let budget = SavedBudget::random(&mut random, today);
                let created = app.create_budget(budget.to_input()).unwrap();
                budgets.insert(created["id"].as_i64().unwrap(), budget);
            }
            _ => {}
        }
        assert_budgets(&app, &budgets, &entries, today, &context);
    }
    assert!(entries.len() > 100 && budgets.len() > 5);
    drop(app);
    let app = TestApp::open(folder.path());
    assert_budgets(&app, &budgets, &entries, today, "after a restart");
}
