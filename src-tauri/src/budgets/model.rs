//! A budget, how it is going, and the order in which budgets are listed.

use std::collections::HashMap;

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize, Serializer};

use super::date_range::{BudgetStatus, DateRange};
use super::owed_loans::{DueLoan, OwedLoans};
use crate::entries::model::{Category, EntryKind, LoanMovement};
use crate::loans::model::write_loan_key;

/// How many of them the home page shows.
const MOST_USED_COUNT: usize = 4;

/// The values of the form, as the user entered them.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BudgetInput {
    pub name: String,
    pub start_date: String,
    pub end_date: String,
    pub expected_income: String,
    pub planned_expenses: Vec<PlannedExpenseInput>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct PlannedExpenseInput {
    pub category: Option<String>,
    pub amount: String,
}

/// What the form shows about its values before they are saved.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BudgetPreview {
    /// None unless both dates are valid and in order.
    pub day_count: Option<i64>,
    /// Of the amounts that are valid.
    pub planned_centavos: i64,
    /// Negative when more is planned. None without a valid expected income.
    pub left_to_plan_centavos: Option<i64>,
}

/// Everything about a budget that users decide, already checked against every rule.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BudgetDetails {
    pub name: String,
    pub range: DateRange,
    pub expected_income_centavos: i64,
    /// At least one, each category and loan at most once, in display order.
    pub planned_expenses: Vec<PlannedExpense>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlannedExpense {
    pub category: BudgetCategory,
    pub amount_centavos: i64,
    /// What a loan that is deleted by now was called.
    pub deleted_loan_label: Option<String>,
}

impl PlannedExpense {
    /// What it is called everywhere in a budget.
    fn describe(&self, loans: &OwedLoans) -> String {
        if let Some(label) = &self.deleted_loan_label {
            return format!("{label} (deleted)");
        }
        match self.category {
            BudgetCategory::Expense(category) => category.label().to_owned(),
            BudgetCategory::Loan(id) => loans
                .find(id)
                .map(|loan| loan.label.clone())
                .unwrap_or_default(),
        }
    }
}

/// What an expense can be planned for: one of the categories, or paying back a loan.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum BudgetCategory {
    Expense(Category),
    /// Has the ID of the loan.
    Loan(i64),
}

impl BudgetCategory {
    /// How the form and the pages name it.
    pub fn key(self) -> String {
        match self {
            Self::Expense(category) => category.key().to_owned(),
            Self::Loan(id) => write_loan_key(id),
        }
    }

    /// Categories in their usual order, and then loans in the order in which they were added.
    pub fn display_position(self) -> (Option<usize>, i64) {
        match self {
            Self::Expense(category) => (category.find_expense_position(), 0),
            Self::Loan(id) => (Some(usize::MAX), id),
        }
    }
}

impl Serialize for BudgetCategory {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.key())
    }
}

/// What the income, expenses, or payments of one day and category or loan add up to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DaySum {
    pub day: NaiveDate,
    pub kind: EntryKind,
    pub centavos: i64,
}

/// A saved budget, with everything that follows from the entries on its days.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Budget {
    pub id: i64,
    pub name: String,
    #[serde(flatten)]
    pub range: DateRange,
    pub day_count: i64,
    pub status: BudgetStatus,
    pub days_left: Option<i64>,
    pub expected_income_centavos: i64,
    pub planned_centavos: i64,
    pub received_centavos: i64,
    /// Of every category and loan, whether it is planned or not.
    pub spent_centavos: i64,
    pub not_planned_centavos: i64,
    /// Negative when more is spent than the expected income.
    pub remaining_centavos: i64,
    pub planned_expenses: Vec<CategoryProgress>,
    /// Those for the home page, the largest share of the plan spent first.
    pub most_used_categories: Vec<BudgetCategory>,
    /// For a copy, or none if that would end too late.
    pub next_range: Option<DateRange>,
    /// What has to be paid of loans in that range.
    pub next_due_loans: Vec<DueLoan>,
    /// Loans with something due in this range that are not planned. None once the budget has ended.
    pub due_not_planned: Vec<DueLoan>,
}

/// How much of a planned expense is spent.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryProgress {
    pub category: BudgetCategory,
    pub label: String,
    pub is_loan_deleted: bool,
    pub planned_centavos: i64,
    pub spent_centavos: i64,
    /// Negative when more is spent than planned.
    pub left_centavos: i64,
}

impl Budget {
    /// Works out how a budget is going from the sums of all days, of which only those in its range count.
    pub fn calculate(
        id: i64,
        details: BudgetDetails,
        sums: &[DaySum],
        loans: &OwedLoans,
        today: NaiveDate,
    ) -> Self {
        let BudgetDetails {
            name,
            range,
            expected_income_centavos,
            planned_expenses,
        } = details;
        let mut planned_expenses: Vec<CategoryProgress> = planned_expenses
            .into_iter()
            .map(|planned| CategoryProgress {
                category: planned.category,
                is_loan_deleted: planned.deleted_loan_label.is_some(),
                label: planned.describe(loans),
                planned_centavos: planned.amount_centavos,
                spent_centavos: 0,
                left_centavos: planned.amount_centavos,
            })
            .collect();
        // There can be many loans, so that looking through them for every sum would take long
        let positions: HashMap<BudgetCategory, usize> = planned_expenses
            .iter()
            .enumerate()
            .map(|(position, planned)| (planned.category, position))
            .collect();
        let mut received_centavos = 0;
        let mut not_planned_centavos = 0;

        for sum in sums.iter().filter(|sum| range.includes(sum.day)) {
            let category = match sum.kind {
                EntryKind::Expense { category } => BudgetCategory::Expense(category),
                EntryKind::Loan {
                    movement: LoanMovement::Payment,
                    loan_id,
                } => BudgetCategory::Loan(loan_id),
                EntryKind::Income { .. } => {
                    received_centavos += sum.centavos;
                    continue;
                }
                EntryKind::Transfer { .. } | EntryKind::Adjustment | EntryKind::Loan { .. } => {
                    continue;
                }
            };
            match positions
                .get(&category)
                .and_then(|position| planned_expenses.get_mut(*position))
            {
                Some(planned) => {
                    planned.spent_centavos += sum.centavos;
                    planned.left_centavos -= sum.centavos;
                }
                None => not_planned_centavos += sum.centavos,
            }
        }

        let spent_centavos = not_planned_centavos
            + planned_expenses
                .iter()
                .map(|planned| planned.spent_centavos)
                .sum::<i64>();
        let status = range.find_status(today);
        let next_range = range.find_next_range();
        let mut due_not_planned = match status {
            BudgetStatus::Ended => Vec::new(),
            BudgetStatus::Current | BudgetStatus::Upcoming => loans.list_due(range),
        };
        due_not_planned.retain(|due| !positions.contains_key(&due.category));
        Self {
            id,
            name,
            range,
            day_count: range.count_days(),
            status,
            days_left: range.count_days_left(today),
            expected_income_centavos,
            planned_centavos: planned_expenses
                .iter()
                .map(|planned| planned.planned_centavos)
                .sum(),
            received_centavos,
            spent_centavos,
            not_planned_centavos,
            remaining_centavos: expected_income_centavos - spent_centavos,
            most_used_categories: find_most_used_categories(&planned_expenses),
            planned_expenses,
            next_range,
            next_due_loans: next_range.map_or_else(Vec::new, |range| loans.list_due(range)),
            due_not_planned,
        }
    }
}

/// The categories with the largest share of their plan spent, then those with the larger plan, and then in
/// display order.
fn find_most_used_categories(planned_expenses: &[CategoryProgress]) -> Vec<BudgetCategory> {
    // Multiplied instead of divided, so that rounding cannot change the order
    let compare_shares = |first: &CategoryProgress, second: &CategoryProgress| {
        let multiply = |spent: i64, planned: i64| i128::from(spent) * i128::from(planned);
        multiply(first.spent_centavos, second.planned_centavos)
            .cmp(&multiply(second.spent_centavos, first.planned_centavos))
    };
    let mut sorted: Vec<&CategoryProgress> = planned_expenses.iter().collect();
    // Keeps the display order of what is equal
    sorted.sort_by(|first, second| {
        compare_shares(second, first).then(second.planned_centavos.cmp(&first.planned_centavos))
    });
    sorted
        .iter()
        .take(MOST_USED_COUNT)
        .map(|planned| planned.category)
        .collect()
}

/// Puts the budgets in the order in which they are listed: current, upcoming, and then ended ones.
pub fn sort_budgets(budgets: &mut [Budget]) {
    budgets.sort_by_key(|budget| {
        let DateRange {
            start_date,
            end_date,
        } = budget.range;
        let (start, end) = (start_date.num_days_from_ce(), end_date.num_days_from_ce());
        // A minus sign puts the latest or the one added last first
        match budget.status {
            BudgetStatus::Current => (0, end, -start, -budget.id),
            BudgetStatus::Upcoming => (1, start, 0, -budget.id),
            BudgetStatus::Ended => (2, -end, 0, -budget.id),
        }
    });
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::dates::DATE_FORMAT;
    use crate::loans::model::{LoanKind, LoanTerms, MovementSum, PaymentPlan, SavedLoan};
    use crate::loans::schedule::Interval;

    const TODAY: &str = "2026-12-24";
    const LARGEST_CENTAVOS: i64 = 99_999_999_999;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, DATE_FORMAT).unwrap()
    }

    fn details(start: &str, end: &str, planned: &[(Category, i64)]) -> BudgetDetails {
        BudgetDetails {
            name: "December".to_owned(),
            range: DateRange {
                start_date: day(start),
                end_date: day(end),
            },
            expected_income_centavos: 2_000_000,
            planned_expenses: planned
                .iter()
                .map(|&(category, amount_centavos)| PlannedExpense {
                    category: BudgetCategory::Expense(category),
                    amount_centavos,
                    deleted_loan_label: None,
                })
                .collect(),
        }
    }

    fn spent(date: &str, category: Category, centavos: i64) -> DaySum {
        DaySum {
            day: day(date),
            kind: EntryKind::Expense { category },
            centavos,
        }
    }

    fn received(date: &str, category: Category, centavos: i64) -> DaySum {
        DaySum {
            day: day(date),
            kind: EntryKind::Income { category },
            centavos,
        }
    }

    /// Food and Transport are planned with ₱6,000.00 and ₱2,000.00 for December.
    fn december(sums: &[DaySum]) -> Budget {
        let planned = [(Category::Food, 600_000), (Category::Transport, 200_000)];
        Budget::calculate(
            1,
            details("2026-12-01", "2026-12-31", &planned),
            sums,
            &OwedLoans::default(),
            day(TODAY),
        )
    }

    fn paid(date: &str, loan_id: i64, movement: LoanMovement, centavos: i64) -> DaySum {
        DaySum {
            day: day(date),
            kind: EntryKind::Loan { movement, loan_id },
            centavos,
        }
    }

    fn plan(category: BudgetCategory, amount_centavos: i64) -> PlannedExpense {
        PlannedExpense {
            category,
            amount_centavos,
            deleted_loan_label: None,
        }
    }

    /// A loan of ₱200.00 for each of 10 months, of which the first ones are paid.
    fn installment(id: i64, name: &str, next_due_date: &str, paid_count: u32) -> SavedLoan {
        SavedLoan {
            id,
            terms: LoanTerms {
                name: name.to_owned(),
                amount_centavos: 20_000,
                kind: LoanKind::Installment {
                    plan: PaymentPlan {
                        payment_count: 10,
                        interval: Interval::Monthly,
                    },
                    paid_before_count: 0,
                    next_due_date: day(next_due_date),
                },
            },
            movements: vec![MovementSum {
                movement: LoanMovement::Payment,
                account_id: 1,
                count: paid_count,
                centavos: 20_000 * i64::from(paid_count),
            }],
        }
    }

    /// The categories and what each has, such as what is spent.
    fn list_progress(
        budget: &Budget,
        read: impl Fn(&CategoryProgress) -> i64,
    ) -> Vec<(String, i64)> {
        budget
            .planned_expenses
            .iter()
            .map(|planned| (planned.category.key(), read(planned)))
            .collect()
    }

    fn list_due_keys(due: &[DueLoan]) -> Vec<(String, i64)> {
        due.iter()
            .map(|due| (due.category.key(), due.due_centavos))
            .collect()
    }

    #[test]
    fn a_budget_matches_the_shared_example() {
        let mut home_credit = installment(3, "Home Credit", "2026-12-15", 1);
        home_credit.terms.amount_centavos = 150_000;
        home_credit.movements[0].centavos = 150_000;
        let loans = OwedLoans::new(&[home_credit, installment(5, "Phone", "2027-01-02", 0)]);
        let budget = Budget::calculate(
            3,
            BudgetDetails {
                name: "Christmas trip".to_owned(),
                planned_expenses: vec![
                    plan(BudgetCategory::Expense(Category::Food), 600_000),
                    plan(BudgetCategory::Expense(Category::Transport), 200_000),
                    PlannedExpense {
                        deleted_loan_label: Some("Ana's debt".to_owned()),
                        ..plan(BudgetCategory::Loan(2), 50_000)
                    },
                    plan(BudgetCategory::Loan(3), 150_000),
                ],
                ..details("2026-12-20", "2027-01-05", &[])
            },
            &[
                received("2026-12-20", Category::Salary, 1_500_000),
                spent("2026-12-20", Category::Food, 400_000),
                spent("2026-12-24", Category::Food, 250_000),
                spent("2026-12-23", Category::Transport, 50_000),
                paid("2026-12-21", 3, LoanMovement::Payment, 150_000),
                spent("2027-01-05", Category::Health, 30_000),
            ],
            &loans,
            day(TODAY),
        );

        let expected: Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/budget.json")).unwrap();
        assert_eq!(json!(budget), expected);
    }

    #[test]
    fn payments_count_for_their_loan_when_it_is_planned_and_otherwise_as_not_planned() {
        let loans = OwedLoans::new(&[
            installment(1, "Home Credit", "2027-01-15", 1),
            installment(2, "Phone", "2027-01-15", 1),
        ]);
        let calculate = |movement| {
            Budget::calculate(
                1,
                BudgetDetails {
                    planned_expenses: vec![
                        plan(BudgetCategory::Expense(Category::Food), 100),
                        plan(BudgetCategory::Loan(1), 15_000),
                    ],
                    ..details("2026-12-01", "2026-12-31", &[])
                },
                &[
                    paid("2026-11-30", 1, movement, 1),
                    paid("2026-12-01", 1, movement, 4_000),
                    paid("2026-12-31", 1, movement, 16_000),
                    paid("2026-12-31", 2, movement, 700),
                    paid("2027-01-01", 1, movement, 2),
                ],
                &loans,
                day(TODAY),
            )
        };

        let budget = calculate(LoanMovement::Payment);
        assert_eq!(
            list_progress(&budget, |planned| planned.spent_centavos),
            [("food".to_owned(), 0), ("loan-1".to_owned(), 20_000)]
        );
        assert_eq!(budget.planned_expenses[1].left_centavos, -5_000);
        assert_eq!(budget.not_planned_centavos, 700);
        assert_eq!(budget.spent_centavos, 20_700);
        assert_eq!(budget.remaining_centavos, 2_000_000 - 20_700);
        assert_eq!(
            budget.most_used_categories,
            [
                BudgetCategory::Loan(1),
                BudgetCategory::Expense(Category::Food)
            ]
        );

        for movement in [
            LoanMovement::Borrowing,
            LoanMovement::Lending,
            LoanMovement::Repayment,
        ] {
            let budget = calculate(movement);
            assert_eq!(budget.spent_centavos, 0, "{movement:?}");
            assert_eq!(budget.received_centavos, 0, "{movement:?}");
            assert_eq!(budget.remaining_centavos, 2_000_000, "{movement:?}");
        }
    }

    #[test]
    fn what_is_due_and_not_planned_is_pointed_out_until_the_budget_ends() {
        let loans = OwedLoans::new(&[
            installment(1, "Home Credit", "2026-11-15", 0),
            installment(2, "Phone", "2026-12-31", 0),
            installment(3, "Fridge", "2026-12-31", 0),
        ]);
        let calculate = |start, end, planned: Vec<PlannedExpense>| {
            Budget::calculate(
                1,
                BudgetDetails {
                    planned_expenses: planned,
                    ..details(start, end, &[])
                },
                &[],
                &loans,
                day(TODAY),
            )
        };
        let food = || plan(BudgetCategory::Expense(Category::Food), 100);

        // Planning a loan with less than what is due is up to the user
        let current = calculate(
            "2026-12-01",
            "2026-12-31",
            vec![food(), plan(BudgetCategory::Loan(2), 1)],
        );
        assert_eq!(
            list_due_keys(&current.due_not_planned),
            [("loan-1".to_owned(), 20_000), ("loan-3".to_owned(), 20_000)]
        );
        assert_eq!(current.due_not_planned[0].label, "Home Credit");

        let upcoming = calculate("2027-01-01", "2027-02-28", vec![food()]);
        assert_eq!(
            list_due_keys(&upcoming.due_not_planned),
            [1, 2, 3].map(|id| (format!("loan-{id}"), 40_000))
        );

        let ended = calculate("2026-11-01", "2026-11-30", vec![food()]);
        assert_eq!(ended.due_not_planned, []);
        // A copy of it is for December
        assert_eq!(
            list_due_keys(&ended.next_due_loans),
            [1, 2, 3].map(|id| (format!("loan-{id}"), 20_000))
        );
    }

    #[test]
    fn nothing_is_spent_or_received_without_entries_on_its_days() {
        let budget = december(&[
            spent("2026-11-30", Category::Food, 100),
            received("2027-01-01", Category::Gifts, 100),
        ]);

        assert_eq!(budget.planned_centavos, 800_000);
        assert_eq!(budget.spent_centavos, 0);
        assert_eq!(budget.received_centavos, 0);
        assert_eq!(budget.not_planned_centavos, 0);
        assert_eq!(budget.remaining_centavos, 2_000_000);
        assert_eq!(
            budget.planned_expenses,
            [(Category::Food, 600_000), (Category::Transport, 200_000)].map(
                |(category, centavos)| CategoryProgress {
                    category: BudgetCategory::Expense(category),
                    label: category.label().to_owned(),
                    is_loan_deleted: false,
                    planned_centavos: centavos,
                    spent_centavos: 0,
                    left_centavos: centavos,
                }
            )
        );
    }

    #[test]
    fn exactly_the_plan_leaves_zero_and_a_centavo_more_is_negative() {
        for (centavos, left) in [(599_999, 1), (600_000, 0), (600_001, -1)] {
            let budget = december(&[spent("2026-12-01", Category::Food, centavos)]);
            assert_eq!(budget.planned_expenses[0].left_centavos, left);
        }
        for (centavos, remaining) in [(1_999_999, 1), (2_000_000, 0), (2_000_001, -1)] {
            let budget = december(&[spent("2026-12-31", Category::Health, centavos)]);
            assert_eq!(budget.remaining_centavos, remaining);
            assert_eq!(budget.not_planned_centavos, centavos);
        }
    }

    #[test]
    fn income_named_other_is_not_spending_on_other() {
        let budget = Budget::calculate(
            1,
            details("2026-12-01", "2026-12-31", &[(Category::Other, 500)]),
            &[
                received("2026-12-02", Category::Other, 300),
                spent("2026-12-02", Category::Other, 200),
            ],
            &OwedLoans::default(),
            day(TODAY),
        );

        assert_eq!(budget.received_centavos, 300);
        assert_eq!(budget.spent_centavos, 200);
        assert_eq!(budget.planned_expenses[0].spent_centavos, 200);
    }

    #[test]
    fn sums_above_the_highest_amount_are_exact() {
        let sums: Vec<DaySum> = (1..=31)
            .map(|number| {
                spent(
                    &format!("2026-12-{number:02}"),
                    Category::Food,
                    300 * LARGEST_CENTAVOS,
                )
            })
            .collect();
        let budget = december(&sums);

        let total = 31 * 300 * LARGEST_CENTAVOS;
        assert_eq!(budget.spent_centavos, total);
        assert_eq!(budget.planned_expenses[0].left_centavos, 600_000 - total);
        assert_eq!(budget.remaining_centavos, 2_000_000 - total);
    }

    #[test]
    fn current_budgets_come_first_then_upcoming_and_ended_ones() {
        // In the order in which they have to be listed, with the ID that says which was added last
        let expected = [
            // Current: the earliest end, then the latest start, then added last
            (4, "2026-12-24", "2026-12-24"),
            (9, "2026-12-20", "2026-12-26"),
            (12, "2026-12-01", "2026-12-26"),
            (2, "2026-12-01", "2026-12-26"),
            (7, "2026-12-01", "2026-12-31"),
            // Upcoming: the earliest start, then added last
            (11, "2026-12-25", "2027-12-31"),
            (3, "2026-12-25", "2026-12-25"),
            (1, "2027-01-01", "2027-01-31"),
            // Ended: the latest end, then added last
            (10, "2026-12-01", "2026-12-23"),
            (5, "2026-12-23", "2026-12-23"),
            (8, "2020-01-01", "2020-12-31"),
        ];
        let mut budgets: Vec<Budget> = expected
            .iter()
            .map(|(id, start, end)| {
                let planned = [(Category::Food, 100)];
                Budget::calculate(
                    *id,
                    details(start, end, &planned),
                    &[],
                    &OwedLoans::default(),
                    day(TODAY),
                )
            })
            .collect();
        budgets.sort_by_key(|budget| budget.id);

        sort_budgets(&mut budgets);

        let ids: Vec<i64> = budgets.iter().map(|budget| budget.id).collect();
        assert_eq!(ids, expected.map(|(id, ..)| id));
    }

    fn assert_most_used(planned_and_spent: &[(Category, i64, i64)], expected: &[Category]) {
        let planned: Vec<(Category, i64)> = planned_and_spent
            .iter()
            .map(|&(category, planned, _)| (category, planned))
            .collect();
        let sums: Vec<DaySum> = planned_and_spent
            .iter()
            .map(|&(category, _, centavos)| spent(TODAY, category, centavos))
            .collect();
        let budget = Budget::calculate(
            1,
            details("2026-12-01", "2026-12-31", &planned),
            &sums,
            &OwedLoans::default(),
            day(TODAY),
        );
        assert_eq!(
            budget.most_used_categories,
            expected
                .iter()
                .map(|&category| BudgetCategory::Expense(category))
                .collect::<Vec<_>>()
        );
    }

    #[test]
    fn the_home_page_gets_the_four_categories_with_the_largest_share_spent() {
        assert_most_used(
            &[
                (Category::Food, 1_000, 100),
                (Category::Transport, 10, 20),
                (Category::Housing, 1_000, 999),
                (Category::Utilities, 1_000, 500),
                (Category::Other, 5, 5),
            ],
            &[
                Category::Transport,
                Category::Other,
                Category::Housing,
                Category::Utilities,
            ],
        );
        // All of them when there are fewer
        assert_most_used(
            &[(Category::Food, 100, 1), (Category::Other, 100, 2)],
            &[Category::Other, Category::Food],
        );
    }

    #[test]
    fn categories_with_the_same_share_are_ordered_by_plan_and_then_as_everywhere() {
        assert_most_used(
            &[
                (Category::Food, 200, 100),
                (Category::Transport, 2_000, 1_000),
                (Category::Housing, 200, 100),
                (Category::Utilities, 900, 0),
                (Category::Health, 1_000, 0),
            ],
            &[
                Category::Transport,
                Category::Food,
                Category::Housing,
                Category::Health,
            ],
        );
    }

    #[test]
    fn shares_that_differ_by_one_centavo_of_the_largest_amounts_are_told_apart() {
        assert_most_used(
            &[
                (Category::Food, LARGEST_CENTAVOS, LARGEST_CENTAVOS - 1),
                (
                    Category::Transport,
                    LARGEST_CENTAVOS - 1,
                    LARGEST_CENTAVOS - 1,
                ),
                (
                    Category::Housing,
                    LARGEST_CENTAVOS,
                    9_000 * LARGEST_CENTAVOS,
                ),
                (
                    Category::Other,
                    LARGEST_CENTAVOS,
                    9_000 * LARGEST_CENTAVOS + 1,
                ),
            ],
            &[
                Category::Other,
                Category::Housing,
                Category::Transport,
                Category::Food,
            ],
        );
    }
}
