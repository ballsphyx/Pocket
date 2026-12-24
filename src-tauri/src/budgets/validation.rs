//! Turns the form's values into a budget that follows every rule in data-model.md.

use std::ops::RangeInclusive;

use chrono::NaiveDate;

use super::date_range::{DateRange, EARLIEST_YEAR, LATEST_YEAR};
use super::model::{
    BudgetDetails, BudgetInput, BudgetPreview, PlannedExpense, PlannedExpenseInput,
};
use crate::entries::model::{Category, EntryType};
use crate::error::{CommandError, Field, FieldError, keep_valid};
use crate::names::parse_name;
use crate::pesos::parse_amount;

const YEARS: RangeInclusive<i32> = EARLIEST_YEAR..=LATEST_YEAR;

/// Checks every value, and either returns the budget or reports each invalid field once.
pub fn validate_budget_input(input: &BudgetInput) -> Result<BudgetDetails, CommandError> {
    let mut errors = Vec::new();
    let name = keep_valid(&mut errors, Field::Name, parse_name(&input.name));
    let range = check_range(&mut errors, input);
    let expected_income_centavos = keep_valid(
        &mut errors,
        Field::ExpectedIncome,
        parse_amount(&input.expected_income),
    );
    let planned_expenses = check_planned_expenses(&mut errors, &input.planned_expenses);

    match (name, range, expected_income_centavos) {
        (Some(name), Some(range), Some(expected_income_centavos)) if errors.is_empty() => {
            Ok(BudgetDetails {
                name,
                range,
                expected_income_centavos,
                planned_expenses,
            })
        }
        _ => Err(CommandError::Validation { fields: errors }),
    }
}

/// Works out what the form shows about its values, leaving out what is missing or not valid yet.
pub fn preview_budget_input(input: &BudgetInput) -> BudgetPreview {
    let planned_centavos = input
        .planned_expenses
        .iter()
        .filter_map(|planned| parse_amount(&planned.amount).ok())
        .sum();
    BudgetPreview {
        day_count: check_range(&mut Vec::new(), input).map(|range| range.count_days()),
        planned_centavos,
        left_to_plan_centavos: parse_amount(&input.expected_income)
            .ok()
            .map(|expected_income_centavos| expected_income_centavos - planned_centavos),
    }
}

/// The order of the dates is only checked when both are valid.
fn check_range(errors: &mut Vec<FieldError>, input: &BudgetInput) -> Option<DateRange> {
    let start_date = keep_valid(
        errors,
        Field::StartDate,
        parse_date(&input.start_date, "Enter a start date that exists."),
    );
    let end_date = keep_valid(
        errors,
        Field::EndDate,
        parse_date(&input.end_date, "Enter an end date that exists.").and_then(|end_date| {
            if start_date.is_some_and(|start_date| end_date < start_date) {
                Err("The end date cannot be before the start date.")
            } else {
                Ok(end_date)
            }
        }),
    );
    start_date
        .zip(end_date)
        .map(|(start_date, end_date)| DateRange {
            start_date,
            end_date,
        })
}

/// Reads a date as the browser's own field gives it, which allows years with more than four digits.
fn parse_date(text: &str, not_a_date: &'static str) -> Result<NaiveDate, &'static str> {
    let is_number = |part: &str| part.bytes().all(|byte| byte.is_ascii_digit());
    let mut parts = text.split('-');
    let (Some(year), Some(month), Some(day), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return Err(not_a_date);
    };
    if year.len() < 4 || month.len() != 2 || day.len() != 2 {
        return Err(not_a_date);
    }
    if ![year, month, day].into_iter().all(is_number) {
        return Err(not_a_date);
    }
    match (year.parse(), month.parse(), day.parse()) {
        (Ok(year), Ok(month), Ok(day)) if YEARS.contains(&year) => {
            NaiveDate::from_ymd_opt(year, month, day).ok_or(not_a_date)
        }
        _ => Err("Enter a date from January 1, 1900 to December 31, 9999."),
    }
}

/// Returns the valid rows, in display order.
fn check_planned_expenses(
    errors: &mut Vec<FieldError>,
    rows: &[PlannedExpenseInput],
) -> Vec<PlannedExpense> {
    if rows.is_empty() {
        errors.push(FieldError {
            field: Field::PlannedExpenses,
            index: None,
            message: "Plan at least one expense.".to_owned(),
        });
    }
    let mut planned_expenses: Vec<PlannedExpense> = Vec::new();
    let mut seen_categories = Vec::new();
    for (index, row) in rows.iter().enumerate() {
        let mut row_errors = Vec::new();
        let category = keep_valid(
            &mut row_errors,
            Field::PlannedCategory,
            parse_category(row.category.as_deref(), &seen_categories),
        );
        let amount_centavos = keep_valid(
            &mut row_errors,
            Field::PlannedAmount,
            parse_amount(&row.amount),
        );
        seen_categories.extend(category);
        errors.extend(row_errors.into_iter().map(|error| FieldError {
            index: Some(index),
            ..error
        }));
        if let Some((category, amount_centavos)) = category.zip(amount_centavos) {
            planned_expenses.push(PlannedExpense {
                category,
                amount_centavos,
            });
        }
    }
    planned_expenses.sort_by_key(|planned| planned.category.find_expense_position());
    planned_expenses
}

fn parse_category(key: Option<&str>, seen: &[Category]) -> Result<Category, &'static str> {
    match key.and_then(|key| EntryType::Expense.find_category(key)) {
        None => Err("Choose a category."),
        Some(category) if seen.contains(&category) => {
            Err("This category is already in the budget. Choose another one.")
        }
        Some(category) => Ok(category),
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::budgets::model::Budget;

    const NO_AMOUNT: &str = "Enter an amount.";
    const NOT_AN_AMOUNT: &str =
        "Enter an amount with only digits and up to two decimal places, such as 1,250.50.";
    const NO_CATEGORY: &str = "Choose a category.";
    const OUT_OF_RANGE: &str = "Enter a date from January 1, 1900 to December 31, 9999.";

    fn rows(planned: &[(Option<&str>, &str)]) -> Vec<PlannedExpenseInput> {
        planned
            .iter()
            .map(|(category, amount)| PlannedExpenseInput {
                category: category.map(str::to_owned),
                amount: (*amount).to_owned(),
            })
            .collect()
    }

    fn valid_input() -> BudgetInput {
        BudgetInput {
            name: "December".to_owned(),
            start_date: "2026-12-01".to_owned(),
            end_date: "2026-12-31".to_owned(),
            expected_income: "20,000".to_owned(),
            planned_expenses: rows(&[(Some("transport"), "2,000"), (Some("food"), "6,000.50")]),
        }
    }

    fn with_dates(start_date: &str, end_date: &str) -> BudgetInput {
        BudgetInput {
            start_date: start_date.to_owned(),
            end_date: end_date.to_owned(),
            ..valid_input()
        }
    }

    fn with_planned(planned: &[(Option<&str>, &str)]) -> BudgetInput {
        BudgetInput {
            planned_expenses: rows(planned),
            ..valid_input()
        }
    }

    /// Checks which fields are reported, in which order, for which row, and with which message.
    fn assert_rejects(input: &BudgetInput, expected: &[(Field, Option<usize>, &str)]) {
        let expected = expected
            .iter()
            .map(|&(field, index, message)| FieldError {
                field,
                index,
                message: message.to_owned(),
            })
            .collect();
        assert_eq!(
            validate_budget_input(input),
            Err(CommandError::Validation { fields: expected }),
            "{input:?}"
        );
    }

    fn day(year: i32, month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(year, month, day).unwrap()
    }

    #[test]
    fn the_input_and_preview_match_the_shared_examples() {
        let input: BudgetInput =
            serde_json::from_str(include_str!("../../../tests/fixtures/budget-input.json"))
                .unwrap();
        assert_eq!(
            input,
            BudgetInput {
                name: "Christmas trip".to_owned(),
                start_date: "2026-12-20".to_owned(),
                end_date: "2027-01-05".to_owned(),
                expected_income: "20,000.00".to_owned(),
                planned_expenses: rows(&[(Some("transport"), "2,000"), (None, "6,000.50")]),
            }
        );

        let preview: Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/budget-preview.json"))
                .unwrap();
        assert_eq!(json!(preview_budget_input(&input)), preview);
    }

    #[test]
    fn keeps_every_value_with_the_planned_expenses_in_display_order() {
        let planned = |category, amount_centavos| PlannedExpense {
            category,
            amount_centavos,
        };
        assert_eq!(
            validate_budget_input(&BudgetInput {
                name: "  December \n pay ".to_owned(),
                ..valid_input()
            }),
            Ok(BudgetDetails {
                name: "December pay".to_owned(),
                range: DateRange {
                    start_date: day(2026, 12, 1),
                    end_date: day(2026, 12, 31),
                },
                expected_income_centavos: 2_000_000,
                planned_expenses: vec![
                    planned(Category::Food, 600_050),
                    planned(Category::Transport, 200_000),
                ],
            })
        );
    }

    #[test]
    fn accepts_the_lowest_and_highest_values() {
        for input in [
            BudgetInput {
                name: "a".to_owned(),
                expected_income: "0.01".to_owned(),
                planned_expenses: rows(&[(Some("other"), "0.01")]),
                ..with_dates("1900-01-01", "1900-01-01")
            },
            BudgetInput {
                name: "a".repeat(50),
                expected_income: "999,999,999.99".to_owned(),
                planned_expenses: rows(&[(Some("other"), "999,999,999.99")]),
                ..with_dates("1900-01-01", "9999-12-31")
            },
        ] {
            assert!(validate_budget_input(&input).is_ok(), "{input:?}");
        }
    }

    #[test]
    fn a_plan_above_the_expected_income_is_accepted() {
        let input = with_planned(&[(Some("food"), "15,000"), (Some("transport"), "6,000")]);

        assert!(validate_budget_input(&input).is_ok());
        assert_eq!(
            preview_budget_input(&input).left_to_plan_centavos,
            Some(-100_000)
        );
    }

    #[test]
    fn rejects_a_date_that_is_missing_or_does_not_exist() {
        for text in [
            "",
            "incomplete",
            "2026-02-30",
            "2026-13-01",
            "2027-02-29",
            "2026-12",
            "2026-12-1",
            "+2026-12-01",
            "2026-12-01T00:00",
        ] {
            assert_rejects(
                &with_dates(text, "2026-12-31"),
                &[(Field::StartDate, None, "Enter a start date that exists.")],
            );
            assert_rejects(
                &with_dates("2026-12-01", text),
                &[(Field::EndDate, None, "Enter an end date that exists.")],
            );
        }
    }

    #[test]
    fn rejects_a_date_that_is_too_early_or_too_late() {
        for text in ["1899-12-31", "0001-01-01", "10000-01-01", "275760-09-13"] {
            assert_rejects(
                &with_dates(text, "2026-12-31"),
                &[(Field::StartDate, None, OUT_OF_RANGE)],
            );
            assert_rejects(
                &with_dates("2026-12-01", text),
                &[(Field::EndDate, None, OUT_OF_RANGE)],
            );
        }
    }

    #[test]
    fn the_order_of_the_dates_is_checked_only_when_both_are_valid() {
        assert_rejects(
            &with_dates("2026-12-31", "2026-12-30"),
            &[(
                Field::EndDate,
                None,
                "The end date cannot be before the start date.",
            )],
        );
        assert_rejects(
            &with_dates("", "1899-12-31"),
            &[
                (Field::StartDate, None, "Enter a start date that exists."),
                (Field::EndDate, None, OUT_OF_RANGE),
            ],
        );
    }

    #[test]
    fn each_missing_part_of_a_planned_expense_is_reported_for_its_row() {
        assert_rejects(
            &with_planned(&[
                (Some("food"), "6,000"),
                (Some("transport"), ""),
                (None, "5"),
                (None, ""),
                (Some("salary"), "5"),
                (Some("health"), "12.505"),
            ]),
            &[
                (Field::PlannedAmount, Some(1), NO_AMOUNT),
                (Field::PlannedCategory, Some(2), NO_CATEGORY),
                (Field::PlannedCategory, Some(3), NO_CATEGORY),
                (Field::PlannedAmount, Some(3), NO_AMOUNT),
                (Field::PlannedCategory, Some(4), NO_CATEGORY),
                (Field::PlannedAmount, Some(5), NOT_AN_AMOUNT),
            ],
        );
    }

    #[test]
    fn a_category_can_be_planned_only_once() {
        assert_rejects(
            &with_planned(&[
                (Some("food"), "1"),
                (Some("other"), "2"),
                (Some("food"), "3"),
            ]),
            &[(
                Field::PlannedCategory,
                Some(2),
                "This category is already in the budget. Choose another one.",
            )],
        );
    }

    #[test]
    fn at_least_one_expense_has_to_be_planned() {
        assert_rejects(
            &with_planned(&[]),
            &[(Field::PlannedExpenses, None, "Plan at least one expense.")],
        );
    }

    #[test]
    fn reports_every_invalid_field_at_once_in_form_order() {
        let input = BudgetInput {
            name: " ".to_owned(),
            start_date: String::new(),
            end_date: String::new(),
            expected_income: "0".to_owned(),
            planned_expenses: rows(&[(None, "")]),
        };

        assert_rejects(
            &input,
            &[
                (Field::Name, None, "Enter a name."),
                (Field::StartDate, None, "Enter a start date that exists."),
                (Field::EndDate, None, "Enter an end date that exists."),
                (
                    Field::ExpectedIncome,
                    None,
                    "Enter an amount of more than zero.",
                ),
                (Field::PlannedCategory, Some(0), NO_CATEGORY),
                (Field::PlannedAmount, Some(0), NO_AMOUNT),
            ],
        );
        assert_eq!(
            preview_budget_input(&input),
            BudgetPreview {
                day_count: None,
                planned_centavos: 0,
                left_to_plan_centavos: None,
            }
        );
    }

    #[test]
    fn the_preview_has_no_days_when_the_dates_are_in_the_wrong_order() {
        assert_eq!(
            preview_budget_input(&with_dates("2026-12-31", "2026-12-30")).day_count,
            None
        );
        assert_eq!(
            preview_budget_input(&with_dates("2026-12-31", "2026-12-31")).day_count,
            Some(1)
        );
    }

    #[test]
    fn the_preview_leaves_out_amounts_that_are_not_finished() {
        let input = with_planned(&[
            (Some("food"), "6,000"),
            (Some("transport"), "12."),
            (None, "100"),
            (Some("health"), "0"),
        ]);

        let preview = preview_budget_input(&input);

        assert_eq!(preview.planned_centavos, 610_000);
        assert_eq!(preview.left_to_plan_centavos, Some(1_390_000));
        let without_income = BudgetInput {
            expected_income: "20,000.".to_owned(),
            ..input
        };
        assert_eq!(
            preview_budget_input(&without_income),
            BudgetPreview {
                left_to_plan_centavos: None,
                ..preview
            }
        );
    }

    #[test]
    fn the_preview_is_the_same_after_saving() {
        let input = valid_input();
        let details = validate_budget_input(&input).unwrap();
        let saved = Budget::calculate(1, details, &[], day(2026, 12, 24));

        assert_eq!(
            preview_budget_input(&input),
            BudgetPreview {
                day_count: Some(saved.day_count),
                planned_centavos: saved.planned_centavos,
                left_to_plan_centavos: Some(
                    saved.expected_income_centavos - saved.planned_centavos
                ),
            }
        );
    }
}
