//! A budget, how it is going, and the order in which budgets are listed.

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use super::date_range::{BudgetStatus, DateRange};
use crate::entries::model::{Category, EntryKind};

/// How many categories the home page shows.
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
    /// At least one, each category at most once, in display order.
    pub planned_expenses: Vec<PlannedExpense>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PlannedExpense {
    pub category: Category,
    pub amount_centavos: i64,
}

/// What the income or expenses of one day and category add up to.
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
    /// Of every category, whether it is planned or not.
    pub spent_centavos: i64,
    pub not_planned_centavos: i64,
    /// Negative when more is spent than the expected income.
    pub remaining_centavos: i64,
    pub planned_expenses: Vec<CategoryProgress>,
    /// The categories for the home page, the largest share of the plan spent first.
    pub most_used_categories: Vec<Category>,
    /// For a copy, or none if that would end too late.
    pub next_range: Option<DateRange>,
}

/// How much of a planned expense is spent.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryProgress {
    pub category: Category,
    pub planned_centavos: i64,
    pub spent_centavos: i64,
    /// Negative when more is spent than planned.
    pub left_centavos: i64,
}

impl Budget {
    /// Works out how a budget is going from the sums of all days, of which only those in its range count.
    pub fn calculate(id: i64, details: BudgetDetails, sums: &[DaySum], today: NaiveDate) -> Self {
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
                planned_centavos: planned.amount_centavos,
                spent_centavos: 0,
                left_centavos: planned.amount_centavos,
            })
            .collect();
        let mut received_centavos = 0;
        let mut not_planned_centavos = 0;

        for sum in sums.iter().filter(|sum| range.includes(sum.day)) {
            match sum.kind {
                EntryKind::Income { .. } => received_centavos += sum.centavos,
                EntryKind::Expense { category } => {
                    match planned_expenses
                        .iter_mut()
                        .find(|planned| planned.category == category)
                    {
                        Some(planned) => {
                            planned.spent_centavos += sum.centavos;
                            planned.left_centavos -= sum.centavos;
                        }
                        None => not_planned_centavos += sum.centavos,
                    }
                }
                EntryKind::Transfer { .. } | EntryKind::Adjustment => {}
            }
        }

        let spent_centavos = not_planned_centavos
            + planned_expenses
                .iter()
                .map(|planned| planned.spent_centavos)
                .sum::<i64>();
        Self {
            id,
            name,
            range,
            day_count: range.count_days(),
            status: range.find_status(today),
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
            next_range: range.find_next_range(),
        }
    }
}

/// The categories with the largest share of their plan spent, then those with the larger plan, and then in
/// display order.
fn find_most_used_categories(planned_expenses: &[CategoryProgress]) -> Vec<Category> {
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
    use crate::budgets::date_range::DATE_FORMAT;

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
                    category,
                    amount_centavos,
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
            day(TODAY),
        )
    }

    #[test]
    fn a_budget_matches_the_shared_example() {
        let planned = [(Category::Food, 600_000), (Category::Transport, 200_000)];
        let budget = Budget::calculate(
            3,
            BudgetDetails {
                name: "Christmas trip".to_owned(),
                ..details("2026-12-20", "2027-01-05", &planned)
            },
            &[
                received("2026-12-20", Category::Salary, 1_500_000),
                spent("2026-12-20", Category::Food, 400_000),
                spent("2026-12-24", Category::Food, 250_000),
                spent("2026-12-23", Category::Transport, 50_000),
                spent("2027-01-05", Category::Health, 30_000),
            ],
            day(TODAY),
        );

        let expected: Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/budget.json")).unwrap();
        assert_eq!(json!(budget), expected);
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
                    category,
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
                Budget::calculate(*id, details(start, end, &planned), &[], day(TODAY))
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
            day(TODAY),
        );
        assert_eq!(budget.most_used_categories, expected);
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
