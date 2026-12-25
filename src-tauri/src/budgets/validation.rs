//! Turns the form's values into a budget that follows every rule in data-model.md.

use super::date_range::DateRange;
use super::model::{
    BudgetCategory, BudgetDetails, BudgetInput, BudgetPreview, PlannedExpense, PlannedExpenseInput,
};
use super::owed_loans::OwedLoans;
use crate::dates::parse_any_date;
use crate::entries::model::EntryType;
use crate::error::{CommandError, Field, FieldError, keep_valid};
use crate::loans::model::read_loan_key;
use crate::names::parse_name;
use crate::pesos::parse_amount;

/// Checks every value, and either returns the budget or reports each invalid field once. `already_planned` is what
/// the saved budget plans, whose loans can stay even when they are paid or deleted.
pub fn validate_budget_input(
    input: &BudgetInput,
    loans: &OwedLoans,
    already_planned: &[PlannedExpense],
) -> Result<BudgetDetails, CommandError> {
    let mut errors = Vec::new();
    let name = keep_valid(&mut errors, Field::Name, parse_name(&input.name));
    let range = check_range(&mut errors, &input.start_date, &input.end_date);
    let expected_income_centavos = keep_valid(
        &mut errors,
        Field::ExpectedIncome,
        parse_amount(&input.expected_income),
    );
    let planned_expenses =
        check_planned_expenses(&mut errors, &input.planned_expenses, loans, already_planned);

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
        day_count: parse_range(&input.start_date, &input.end_date).map(|range| range.count_days()),
        planned_centavos,
        left_to_plan_centavos: parse_amount(&input.expected_income)
            .ok()
            .map(|expected_income_centavos| expected_income_centavos - planned_centavos),
    }
}

/// The range of two dates from the form, or none unless both are valid and in order.
pub fn parse_range(start_date: &str, end_date: &str) -> Option<DateRange> {
    check_range(&mut Vec::new(), start_date, end_date)
}

/// The order of the dates is only checked when both are valid.
fn check_range(
    errors: &mut Vec<FieldError>,
    start_date: &str,
    end_date: &str,
) -> Option<DateRange> {
    let start_date = keep_valid(
        errors,
        Field::StartDate,
        parse_any_date(start_date, "Enter a start date that exists."),
    );
    let end_date = keep_valid(
        errors,
        Field::EndDate,
        parse_any_date(end_date, "Enter an end date that exists.").and_then(|end_date| {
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

/// Returns the valid rows, in display order.
fn check_planned_expenses(
    errors: &mut Vec<FieldError>,
    rows: &[PlannedExpenseInput],
    loans: &OwedLoans,
    already_planned: &[PlannedExpense],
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
            find_category(row.category.as_deref(), loans, already_planned).and_then(|category| {
                if seen_categories.contains(&category) {
                    Err("This category is already in the budget. Choose another one.")
                } else {
                    Ok(category)
                }
            }),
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
                deleted_loan_label: already_planned
                    .iter()
                    .find(|planned| planned.category == category)
                    .and_then(|planned| planned.deleted_loan_label.clone()),
            });
        }
    }
    planned_expenses.sort_by_key(|planned| planned.category.display_position());
    planned_expenses
}

/// A category, a loan that still has to be paid, or one that is already in the budget.
fn find_category(
    key: Option<&str>,
    loans: &OwedLoans,
    already_planned: &[PlannedExpense],
) -> Result<BudgetCategory, &'static str> {
    let find = |key: &str| {
        if let Some(category) = EntryType::Expense.find_category(key) {
            return Some(BudgetCategory::Expense(category));
        }
        let id = read_loan_key(key)?;
        let category = BudgetCategory::Loan(id);
        let is_owed = loans.find(id).is_some_and(|loan| !loan.is_paid);
        let is_planned = || {
            already_planned
                .iter()
                .any(|planned| planned.category == category)
        };
        (is_owed || is_planned()).then_some(category)
    };
    key.and_then(find).ok_or("Choose a category.")
}

#[cfg(test)]
mod tests {
    use chrono::NaiveDate;
    use serde_json::{Value, json};

    use super::*;
    use crate::budgets::model::Budget;
    use crate::entries::model::{Category, LoanMovement};
    use crate::loans::model::{LoanKind, LoanTerms, MovementSum, Origin, SavedLoan};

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

    /// Without any loans.
    fn validate(input: &BudgetInput) -> Result<BudgetDetails, CommandError> {
        validate_budget_input(input, &OwedLoans::default(), &[])
    }

    /// ₱200.00 borrowed or lent, of which some is paid back.
    fn personal_loan(id: i64, is_lent: bool, paid_centavos: i64) -> SavedLoan {
        let origin = Origin {
            account_id: 1,
            date: day(2026, 12, 1),
        };
        SavedLoan {
            id,
            terms: LoanTerms {
                name: "Ana".to_owned(),
                amount_centavos: 20_000,
                kind: if is_lent {
                    LoanKind::Lent { origin }
                } else {
                    LoanKind::Borrowed { origin, plan: None }
                },
            },
            movements: vec![MovementSum {
                movement: if is_lent {
                    LoanMovement::Repayment
                } else {
                    LoanMovement::Payment
                },
                account_id: 1,
                count: 1,
                centavos: paid_centavos,
            }],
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
            validate(input),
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
                planned_expenses: rows(&[
                    (Some("transport"), "2,000"),
                    (None, "6,000.50"),
                    (Some("loan-3"), "1,500.00")
                ]),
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
            category: BudgetCategory::Expense(category),
            amount_centavos,
            deleted_loan_label: None,
        };
        assert_eq!(
            validate(&BudgetInput {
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

    /// Loan 1 is owed, 2 is lent, 3 is paid, and 4 is gone.
    fn some_loans() -> OwedLoans {
        OwedLoans::new(&[
            personal_loan(1, false, 5_000),
            personal_loan(2, true, 0),
            personal_loan(3, false, 20_000),
            personal_loan(12, false, 0),
        ])
    }

    fn list_planned(details: &BudgetDetails) -> Vec<(String, i64, Option<&str>)> {
        details
            .planned_expenses
            .iter()
            .map(|planned| {
                (
                    planned.category.key(),
                    planned.amount_centavos,
                    planned.deleted_loan_label.as_deref(),
                )
            })
            .collect()
    }

    #[test]
    fn accepts_loans_that_are_owed_after_the_categories() {
        let input = with_planned(&[
            (Some("loan-12"), "2"),
            (Some("loan-1"), "999,999,999.99"),
            (Some("other"), "1"),
        ]);
        let details = validate_budget_input(&input, &some_loans(), &[]).unwrap();
        assert_eq!(
            list_planned(&details),
            [
                ("other".to_owned(), 100, None),
                ("loan-1".to_owned(), 99_999_999_999, None),
                ("loan-12".to_owned(), 200, None),
            ]
        );

        // Also without any category
        let input = with_planned(&[(Some("loan-1"), "1")]);
        assert!(validate_budget_input(&input, &some_loans(), &[]).is_ok());
    }

    #[test]
    fn rejects_loans_that_are_lent_paid_gone_or_no_loans_at_all() {
        for key in [
            "loan-2",
            "loan-3",
            "loan-4",
            "loan-",
            "loan-x",
            "loan-01",
            "loan-+1",
            "loan--1",
            "Loan-1",
            "1",
            "loan-99999999999999999999",
        ] {
            assert_eq!(
                validate_budget_input(
                    &with_planned(&[(Some("food"), "1"), (Some(key), "1")]),
                    &some_loans(),
                    &[]
                ),
                Err(CommandError::Validation {
                    fields: vec![FieldError {
                        field: Field::PlannedCategory,
                        index: Some(1),
                        message: NO_CATEGORY.to_owned(),
                    }]
                }),
                "{key}"
            );
        }
    }

    #[test]
    fn loans_that_the_budget_already_has_can_stay_when_they_are_paid_or_deleted() {
        let planned = |id, label: Option<&str>| PlannedExpense {
            category: BudgetCategory::Loan(id),
            amount_centavos: 5,
            deleted_loan_label: label.map(str::to_owned),
        };
        let input = with_planned(&[(Some("loan-4"), "2"), (Some("loan-3"), "1")]);

        let details = validate_budget_input(
            &input,
            &some_loans(),
            &[planned(3, None), planned(4, Some("Ben's debt"))],
        )
        .unwrap();

        assert_eq!(
            list_planned(&details),
            [
                ("loan-3".to_owned(), 100, None),
                ("loan-4".to_owned(), 200, Some("Ben's debt")),
            ]
        );
    }

    #[test]
    fn rejects_the_same_loan_twice_beside_the_later_one() {
        let input = with_planned(&[
            (Some("loan-1"), "1"),
            (Some("food"), "1"),
            (Some("loan-1"), ""),
        ]);
        assert_eq!(
            validate_budget_input(&input, &some_loans(), &[]),
            Err(CommandError::Validation {
                fields: vec![
                    FieldError {
                        field: Field::PlannedCategory,
                        index: Some(2),
                        message: "This category is already in the budget. Choose another one."
                            .to_owned(),
                    },
                    FieldError {
                        field: Field::PlannedAmount,
                        index: Some(2),
                        message: NO_AMOUNT.to_owned(),
                    },
                ]
            })
        );
    }

    #[test]
    fn accepts_every_category_together_with_many_loans() {
        let loans: Vec<SavedLoan> = (1..=100).map(|id| personal_loan(id, false, 0)).collect();
        let mut keys: Vec<String> = EntryType::Expense
            .categories()
            .iter()
            .map(|category| category.key().to_owned())
            .collect();
        keys.extend((1..=100).map(|id| format!("loan-{id}")));
        let planned: Vec<(Option<&str>, &str)> =
            keys.iter().map(|key| (Some(key.as_str()), "1")).collect();

        let details =
            validate_budget_input(&with_planned(&planned), &OwedLoans::new(&loans), &[]).unwrap();

        let saved: Vec<String> = details
            .planned_expenses
            .iter()
            .map(|planned| planned.category.key())
            .collect();
        assert_eq!(saved, keys);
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
            assert!(validate(&input).is_ok(), "{input:?}");
        }
    }

    #[test]
    fn a_plan_above_the_expected_income_is_accepted() {
        let input = with_planned(&[(Some("food"), "15,000"), (Some("transport"), "6,000")]);

        assert!(validate(&input).is_ok());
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
        let details = validate(&input).unwrap();
        let saved = Budget::calculate(1, details, &[], &OwedLoans::default(), day(2026, 12, 24));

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
