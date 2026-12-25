//! Turns the values of both forms into a loan or payment that follows every rule in data-model.md.

use chrono::{NaiveDate, NaiveDateTime};

use super::model::{
    LoanInput, LoanKind, LoanPreview, LoanTerms, LoanType, Origin, PaymentInput, PaymentPlan,
    SavedLoan,
};
use super::schedule::UnpaidAmounts;
use crate::accounts::model::Account;
use crate::accounts::spending::{check_account, check_balance, find_account, find_limit};
use crate::dates::{describe_date, parse_any_date, parse_date, parse_past_date};
use crate::entries::model::{EntryDetails, EntryKind, LoanMovement};
use crate::error::{CommandError, Field, FieldError, keep_valid};
use crate::names::parse_name;
use crate::numbers::parse_whole_number;
use crate::pesos::{format_pesos, parse_amount};

const MAX_PAYMENT_COUNT: u32 = 3_650;
const NO_DATE: &str = "Enter a date that exists.";
const NO_ACCOUNT: &str = "Choose an account.";

/// A loan that follows every rule.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CheckedLoan {
    pub terms: LoanTerms,
    /// Whether borrowing or lending it moves money now, instead of having done so before the app knew about it.
    pub changes_balance: bool,
}

/// Checks every value, and either returns the loan or reports each invalid field once. `stored` is the loan that
/// is edited, whose kind never changes, or none for a new one.
pub fn validate_loan_input(
    input: &LoanInput,
    stored: Option<&SavedLoan>,
    accounts: &[Account],
    today: NaiveDate,
) -> Result<CheckedLoan, CommandError> {
    let kind = stored.map_or(input.kind, |stored| stored.terms.kind.without_values());
    match kind {
        LoanType::Installment => validate_installment(input),
        LoanType::Borrowed => validate_personal(input, stored, accounts, today, false),
        LoanType::Lent => validate_personal(input, stored, accounts, today, true),
    }
}

/// Checks the new name of a loan, which can always be changed.
pub fn validate_loan_name(name: &str) -> Result<String, CommandError> {
    let mut errors = Vec::new();
    keep_valid(&mut errors, Field::Name, parse_name(name))
        .ok_or(CommandError::Validation { fields: errors })
}

fn validate_installment(input: &LoanInput) -> Result<CheckedLoan, CommandError> {
    let mut errors = Vec::new();
    let name = keep_valid(&mut errors, Field::Name, parse_name(&input.name));
    let amount_centavos = keep_valid(&mut errors, Field::Amount, parse_amount(&input.amount));

    let payment_count = parse_payment_count(&input.payment_count);
    // What is too many depends on the total
    let paid_before_count = payment_count
        .ok()
        .map(|payment_count| parse_paid_before_count(&input.paid_before_count, payment_count));
    let next_due_date = parse_any_date(&input.next_due_date, NO_DATE);
    let kind = match (payment_count, paid_before_count, next_due_date) {
        (Ok(payment_count), Some(Ok(paid_before_count)), Ok(next_due_date)) => {
            Some(LoanKind::Installment {
                plan: PaymentPlan {
                    payment_count,
                    interval: input.interval,
                },
                paid_before_count,
                next_due_date,
            })
        }
        _ => None,
    };
    check_payment_count(&mut errors, payment_count, kind);
    if let Some(paid_before_count) = paid_before_count {
        keep_valid(&mut errors, Field::PaidBeforeCount, paid_before_count);
    }
    keep_valid(&mut errors, Field::NextDueDate, next_due_date);
    finish(errors, name, amount_centavos, kind, false)
}

/// `is_lent` is false for a borrowed loan.
fn validate_personal(
    input: &LoanInput,
    stored: Option<&SavedLoan>,
    accounts: &[Account],
    today: NaiveDate,
    is_lent: bool,
) -> Result<CheckedLoan, CommandError> {
    let mut errors = Vec::new();
    let date = parse_past_date(&input.date, today);
    let changes_balance = date.is_ok_and(|date| match stored {
        // Only another date decides it again
        Some(stored) if stored.is_from(date) => stored.changed_balance(),
        _ => date == find_opening_day(input, today),
    });
    let payment_count =
        (input.is_scheduled && !is_lent).then(|| parse_payment_count(&input.payment_count));

    let account = find_account(accounts, input.account_id);
    // Only money that leaves an account now has to be there
    let limit = account
        .filter(|_| is_lent && changes_balance)
        .map(|account| {
            let stored_change = stored.map_or(0, |stored| stored.find_change(account.id));
            find_limit(account, stored_change)
        });
    let amount_centavos = keep_valid(
        &mut errors,
        Field::Amount,
        parse_amount(&input.amount).and_then(|centavos| match payment_count {
            Some(Ok(count)) if centavos < i64::from(count) => Err(
                "Enter a larger amount or fewer payments. Each payment has to be at least ₱0.01.",
            ),
            _ => Ok(centavos),
        }),
    )
    .and_then(|centavos| {
        let result = check_balance(centavos, limit);
        keep_valid(&mut errors, Field::Balance, result)
    });
    let name = keep_valid(&mut errors, Field::Name, parse_name(&input.name));
    let account_id = keep_account(&mut errors, account, limit);
    keep_valid(&mut errors, Field::Date, date);

    let origin = account_id
        .zip(date.ok())
        .map(|(account_id, date)| Origin { account_id, date });
    let kind = origin.and_then(|origin| {
        Some(if is_lent {
            LoanKind::Lent { origin }
        } else {
            let plan = match payment_count {
                Some(payment_count) => Some(PaymentPlan {
                    payment_count: payment_count.ok()?,
                    interval: input.interval,
                }),
                None => None,
            };
            LoanKind::Borrowed { origin, plan }
        })
    });
    if let Some(payment_count) = payment_count {
        check_payment_count(&mut errors, payment_count, kind);
    }
    finish(errors, name, amount_centavos, kind, changes_balance)
}

fn finish(
    errors: Vec<FieldError>,
    name: Option<String>,
    amount_centavos: Option<i64>,
    kind: Option<LoanKind>,
    changes_balance: bool,
) -> Result<CheckedLoan, CommandError> {
    match (name, amount_centavos, kind) {
        (Some(name), Some(amount_centavos), Some(kind)) if errors.is_empty() => Ok(CheckedLoan {
            terms: LoanTerms {
                name,
                amount_centavos,
                kind,
            },
            changes_balance,
        }),
        _ => Err(CommandError::Validation { fields: errors }),
    }
}

fn parse_payment_count(text: &str) -> Result<u32, &'static str> {
    parse_whole_number(text)
        .filter(|count| (1..=MAX_PAYMENT_COUNT).contains(count))
        .ok_or("Enter a whole number from 1 to 3,650.")
}

fn parse_paid_before_count(text: &str, payment_count: u32) -> Result<u32, &'static str> {
    match parse_whole_number(text) {
        None => Err("Enter a whole number, or 0 if there are none."),
        Some(count) if count >= payment_count => Err("Enter less than the total payments."),
        Some(count) => Ok(count),
    }
}

/// When the last payment is due is only checked once everything that decides it is valid, which `kind` then has.
fn check_payment_count(
    errors: &mut Vec<FieldError>,
    payment_count: Result<u32, &'static str>,
    kind: Option<LoanKind>,
) {
    let ends_too_late = kind
        .and_then(LoanKind::schedule)
        .is_some_and(|schedule| !schedule.ends_in_time());
    let result = payment_count.and_then(|count| {
        if ends_too_late {
            Err("The last payment would be after December 31, 9999. Enter fewer payments.")
        } else {
            Ok(count)
        }
    });
    keep_valid(errors, Field::PaymentCount, result);
}

fn keep_account(
    errors: &mut Vec<FieldError>,
    account: Option<&Account>,
    limit: Option<i64>,
) -> Option<i64> {
    let result = account
        .ok_or_else(|| NO_ACCOUNT.to_owned())
        .and_then(|account| check_account(account, limit));
    keep_valid(errors, Field::Account, result)
}

/// The day that the user saw as today, even when it is saved after midnight.
fn find_opening_day(input: &LoanInput, today: NaiveDate) -> NaiveDate {
    parse_date(&input.opened_on)
        .ok()
        .filter(|date| *date <= today)
        .unwrap_or(today)
}

/// Works out what the form shows about its values, leaving out what is missing or not valid yet.
pub fn preview_loan_input(input: &LoanInput) -> LoanPreview {
    let amount_centavos = parse_amount(&input.amount).ok();
    let payment_count = parse_payment_count(&input.payment_count).ok();
    match input.kind {
        LoanType::Installment => {
            let total_centavos = amount_centavos
                .zip(payment_count)
                .map(|(bill_centavos, count)| bill_centavos * i64::from(count));
            LoanPreview {
                total_centavos,
                payment_centavos: amount_centavos.filter(|_| total_centavos.is_some()),
                last_payment_centavos: None,
            }
        }
        LoanType::Borrowed if input.is_scheduled => {
            let amounts = amount_centavos
                .zip(payment_count)
                .filter(|(centavos, count)| *centavos >= i64::from(*count))
                .and_then(|(centavos, count)| {
                    UnpaidAmounts::divide(centavos, centavos / i64::from(count), count)
                });
            LoanPreview {
                total_centavos: amount_centavos,
                payment_centavos: amounts.map(|amounts| amounts.find(0)),
                last_payment_centavos: amounts.map(|amounts| amounts.last_centavos).filter(
                    |last_centavos| {
                        amounts.is_some_and(|amounts| amounts.find(0) != *last_centavos)
                    },
                ),
            }
        }
        LoanType::Borrowed | LoanType::Lent => LoanPreview {
            total_centavos: amount_centavos,
            ..LoanPreview::default()
        },
    }
}

/// Checks a payment of a loan as it is now, and either returns its entry or reports each invalid field once.
pub fn validate_payment_input(
    input: &PaymentInput,
    loan: &SavedLoan,
    accounts: &[Account],
    now: NaiveDateTime,
) -> Result<EntryDetails, CommandError> {
    let left_centavos = loan.left_centavos();
    if left_centavos == 0 || input.shown_left_centavos != left_centavos {
        return Err(CommandError::NotFound {
            message:
                "This loan has changed since you opened this. Close it and look at the loan again."
                    .to_owned(),
        });
    }

    let movement = match loan.terms.kind {
        LoanKind::Installment { .. } | LoanKind::Borrowed { .. } => LoanMovement::Payment,
        LoanKind::Lent { .. } => LoanMovement::Repayment,
    };
    let account = find_account(accounts, input.account_id);
    // Money that comes back needs nothing in the account
    let limit = account
        .filter(|_| movement == LoanMovement::Payment)
        .map(|account| find_limit(account, 0));

    let mut errors = Vec::new();
    let due_centavos = loan.find_unpaid().map(|unpaid| unpaid.amounts.find(0));
    let amount_centavos = match due_centavos {
        Some(due_centavos) => Some(due_centavos),
        None => keep_valid(
            &mut errors,
            Field::Amount,
            parse_open_amount(&input.amount, left_centavos),
        )
        .and_then(|centavos| {
            let result = check_balance(centavos, limit);
            keep_valid(&mut errors, Field::Balance, result)
        }),
    };
    let account_id = match (due_centavos, limit) {
        // There is no field for the amount, so only another account helps
        (Some(due_centavos), Some(limit)) if (1..due_centavos).contains(&limit) => {
            let message = format!(
                "This account has less than {}. Choose another one.",
                format_pesos(due_centavos)
            );
            keep_valid(&mut errors, Field::Account, Err(message))
        }
        _ => keep_account(&mut errors, account, limit),
    };
    let date = keep_valid(
        &mut errors,
        Field::Date,
        parse_payment_date(&input.date, loan.terms.kind.origin(), now.date()),
    );

    match (amount_centavos, account_id, date) {
        (Some(amount_centavos), Some(account_id), Some(date)) if errors.is_empty() => {
            Ok(EntryDetails {
                kind: EntryKind::Loan {
                    movement,
                    loan_id: loan.id,
                },
                amount_centavos,
                account_id,
                note: None,
                occurred_at: date.and_time(now.time()),
            })
        }
        _ => Err(CommandError::Validation { fields: errors }),
    }
}

/// The amount of a payment that users choose themselves.
fn parse_open_amount(text: &str, left_centavos: i64) -> Result<i64, String> {
    let centavos = parse_amount(text)?;
    if centavos > left_centavos {
        return Err(format!(
            "Only {} is left. Enter that or less.",
            format_pesos(left_centavos)
        ));
    }
    Ok(centavos)
}

/// `origin` is none for an installment loan, which has no date of its own.
fn parse_payment_date(
    text: &str,
    origin: Option<Origin>,
    today: NaiveDate,
) -> Result<NaiveDate, String> {
    let date = parse_past_date(text, today)?;
    match origin {
        Some(origin) if date < origin.date => Err(format!(
            "The date cannot be before the loan, which is from {}.",
            describe_date(origin.date)
        )),
        _ => Ok(date),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::accounts::model::{AccountType, describe_empty};
    use crate::entries::model::{EntryKind, LoanMovement};
    use crate::error::Field;
    use crate::loans::model::{LoanKind, LoanType, MovementSum, Origin, PaymentPlan, list_loans};
    use crate::loans::schedule::Interval;
    use crate::pesos::MAX_AMOUNT_CENTAVOS;

    fn day(year: i32, month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(year, month, day).unwrap()
    }

    fn today() -> NaiveDate {
        day(2026, 12, 24)
    }

    fn now() -> NaiveDateTime {
        today().and_hms_opt(18, 30, 45).unwrap()
    }

    /// 12 payments of ₱1,500.00.
    fn installment_input() -> LoanInput {
        LoanInput {
            kind: LoanType::Installment,
            name: "Home Credit".to_owned(),
            amount: "1,500".to_owned(),
            account_id: None,
            date: String::new(),
            is_scheduled: false,
            payment_count: "12".to_owned(),
            interval: Interval::Monthly,
            paid_before_count: "3".to_owned(),
            next_due_date: "2027-01-15".to_owned(),
            opened_on: "2026-12-24".to_owned(),
        }
    }

    /// ₱3,000.00 today, without a schedule.
    fn borrowed_input() -> LoanInput {
        LoanInput {
            kind: LoanType::Borrowed,
            name: "Ana".to_owned(),
            amount: "3,000".to_owned(),
            account_id: Some(1),
            date: "2026-12-24".to_owned(),
            payment_count: String::new(),
            paid_before_count: "0".to_owned(),
            next_due_date: String::new(),
            ..installment_input()
        }
    }

    fn scheduled_input(payment_count: &str) -> LoanInput {
        LoanInput {
            is_scheduled: true,
            payment_count: payment_count.to_owned(),
            ..borrowed_input()
        }
    }

    fn lent_input() -> LoanInput {
        LoanInput {
            kind: LoanType::Lent,
            name: "Ben".to_owned(),
            ..borrowed_input()
        }
    }

    /// "Wallet" and "GCash" with these balances.
    fn accounts_with(wallet_centavos: i64, gcash_centavos: i64) -> Vec<Account> {
        [(1, "Wallet", wallet_centavos), (2, "GCash", gcash_centavos)]
            .map(|(id, name, balance_centavos)| Account {
                id,
                name: name.to_owned(),
                account_type: AccountType::Cash,
                balance_centavos,
                in_use_message: None,
                empty_message: describe_empty(balance_centavos),
            })
            .into()
    }

    fn validate(input: &LoanInput) -> Result<CheckedLoan, CommandError> {
        let accounts = accounts_with(MAX_AMOUNT_CENTAVOS, MAX_AMOUNT_CENTAVOS);
        validate_loan_input(input, None, &accounts, today())
    }

    /// The message for each invalid field, in the order reported.
    fn list_messages<T: std::fmt::Debug>(result: Result<T, CommandError>) -> Vec<(Field, String)> {
        match result {
            Err(CommandError::Validation { fields }) => fields
                .into_iter()
                .map(|error| (error.field, error.message))
                .collect(),
            Err(other) => panic!("expected a validation error, got {other:?}"),
            Ok(_) => Vec::new(),
        }
    }

    fn message(field: Field, text: &str) -> Vec<(Field, String)> {
        vec![(field, text.to_owned())]
    }

    fn saved(input: &LoanInput, movements: Vec<MovementSum>) -> SavedLoan {
        SavedLoan {
            id: 12,
            terms: validate(input).unwrap().terms,
            movements,
        }
    }

    fn payment_sum(movement: LoanMovement, count: u32, centavos: i64) -> MovementSum {
        MovementSum {
            movement,
            account_id: 1,
            count,
            centavos,
        }
    }

    fn payment_input(shown_left_centavos: i64) -> PaymentInput {
        PaymentInput {
            amount: String::new(),
            account_id: Some(1),
            date: "2026-12-24".to_owned(),
            shown_left_centavos,
        }
    }

    fn pay(
        input: &PaymentInput,
        loan: &SavedLoan,
        wallet_centavos: i64,
    ) -> Result<EntryDetails, CommandError> {
        validate_payment_input(input, loan, &accounts_with(wallet_centavos, 0), now())
    }

    const COUNT_MESSAGE: &str = "Enter a whole number from 1 to 3,650.";
    const LATE_MESSAGE: &str =
        "The last payment would be after December 31, 9999. Enter fewer payments.";

    #[test]
    fn a_loan_and_its_preview_match_the_shared_examples() {
        let input: LoanInput =
            serde_json::from_str(include_str!("../../../tests/fixtures/loan-input.json")).unwrap();

        assert_eq!(
            input,
            LoanInput {
                amount: "1,000.00".to_owned(),
                ..scheduled_input("3")
            }
        );
        assert_eq!(
            serde_json::to_value(preview_loan_input(&input)).unwrap(),
            serde_json::from_str::<serde_json::Value>(include_str!(
                "../../../tests/fixtures/loan-preview.json"
            ))
            .unwrap()
        );
    }

    #[test]
    fn a_payment_matches_the_shared_example() {
        let input: PaymentInput =
            serde_json::from_str(include_str!("../../../tests/fixtures/payment-input.json"))
                .unwrap();

        assert_eq!(input, payment_input(300_000));
    }

    #[test]
    fn an_installment_loan_has_every_value_and_changes_no_balance() {
        let input = LoanInput {
            name: "  Home \n Credit ".to_owned(),
            ..installment_input()
        };

        assert_eq!(
            validate(&input).unwrap(),
            CheckedLoan {
                terms: LoanTerms {
                    name: "Home Credit".to_owned(),
                    amount_centavos: 150_000,
                    kind: LoanKind::Installment {
                        plan: PaymentPlan {
                            payment_count: 12,
                            interval: Interval::Monthly,
                        },
                        paid_before_count: 3,
                        next_due_date: day(2027, 1, 15),
                    },
                },
                changes_balance: false,
            }
        );
    }

    #[test]
    fn personal_loans_have_every_value() {
        let origin = Origin {
            account_id: 1,
            date: today(),
        };
        let plan = PaymentPlan {
            payment_count: 3,
            interval: Interval::Monthly,
        };
        for (input, kind) in [
            (borrowed_input(), LoanKind::Borrowed { origin, plan: None }),
            (
                scheduled_input("3"),
                LoanKind::Borrowed {
                    origin,
                    plan: Some(plan),
                },
            ),
            (lent_input(), LoanKind::Lent { origin }),
            (
                // A lent loan has no schedule, so these are ignored
                LoanInput {
                    is_scheduled: true,
                    payment_count: "many".to_owned(),
                    ..lent_input()
                },
                LoanKind::Lent { origin },
            ),
        ] {
            let loan = validate(&input).unwrap();
            assert_eq!(loan.terms.name, input.name);
            assert_eq!(loan.terms.amount_centavos, 300_000);
            assert_eq!(loan.terms.kind, kind);
            assert!(loan.changes_balance);
        }
    }

    #[test]
    fn the_lowest_and_highest_values_are_accepted() {
        for (amount, payment_count, paid_before_count, next_due_date) in [
            ("0.01", "1", "0", "1900-01-01"),
            ("999,999,999.99", "3,650", "3,649", "9999-12-31"),
            ("1", "3650", " 0 ", "2026-01-01"),
        ] {
            let input = LoanInput {
                amount: amount.to_owned(),
                payment_count: payment_count.to_owned(),
                paid_before_count: paid_before_count.to_owned(),
                next_due_date: next_due_date.to_owned(),
                ..installment_input()
            };
            assert!(validate(&input).is_ok(), "{input:?}");
        }
        for date in ["1900-01-01", "2026-12-24"] {
            let input = LoanInput {
                date: date.to_owned(),
                ..scheduled_input("3,650")
            };
            assert!(validate(&input).is_ok(), "{input:?}");
        }
    }

    #[test]
    fn the_number_of_payments_is_whole_and_from_1_to_3650() {
        for payment_count in [
            "",
            " ",
            "0",
            "-1",
            "1.5",
            "3,651",
            "36,5",
            "twelve",
            "9".repeat(40).as_str(),
        ] {
            let input = LoanInput {
                payment_count: payment_count.to_owned(),
                // Only checked once the total is right
                paid_before_count: "none".to_owned(),
                ..installment_input()
            };
            let expected = message(Field::PaymentCount, COUNT_MESSAGE);
            assert_eq!(list_messages(validate(&input)), expected, "{payment_count}");
            assert_eq!(
                list_messages(validate(&scheduled_input(payment_count))),
                expected
            );
        }
    }

    #[test]
    fn at_least_one_payment_is_left_when_a_loan_is_added() {
        for (paid_before_count, expected) in [
            ("", "Enter a whole number, or 0 if there are none."),
            ("-1", "Enter a whole number, or 0 if there are none."),
            ("1.0", "Enter a whole number, or 0 if there are none."),
            ("12", "Enter less than the total payments."),
            ("4,000", "Enter less than the total payments."),
        ] {
            let input = LoanInput {
                paid_before_count: paid_before_count.to_owned(),
                ..installment_input()
            };
            assert_eq!(
                list_messages(validate(&input)),
                message(Field::PaidBeforeCount, expected),
                "{paid_before_count}"
            );
        }
    }

    #[test]
    fn the_next_due_date_is_a_day_that_the_app_can_show() {
        const RANGE: &str = "Enter a date from January 1, 1900 to December 31, 9999.";
        const MISSING: &str = "Enter a date that exists.";
        for (next_due_date, expected) in [
            ("", MISSING),
            ("2027-02-30", MISSING),
            ("2027-02", MISSING),
            ("1899-12-31", RANGE),
            ("10000-01-01", RANGE),
        ] {
            let input = LoanInput {
                next_due_date: next_due_date.to_owned(),
                ..installment_input()
            };
            assert_eq!(
                list_messages(validate(&input)),
                message(Field::NextDueDate, expected),
                "{next_due_date}"
            );
        }
    }

    #[test]
    fn the_last_payment_is_not_after_9999() {
        let with_next_due_date = |date: &str, payment_count: &str| LoanInput {
            next_due_date: date.to_owned(),
            payment_count: payment_count.to_owned(),
            interval: Interval::Yearly,
            ..installment_input()
        };

        // Three of them were already made, so these are 2 and 3 due dates
        assert!(validate(&with_next_due_date("9998-06-01", "5")).is_ok());
        assert_eq!(
            list_messages(validate(&with_next_due_date("9998-06-01", "6"))),
            message(Field::PaymentCount, LATE_MESSAGE)
        );
        let yearly = LoanInput {
            interval: Interval::Yearly,
            ..scheduled_input("3,650")
        };
        assert!(validate(&yearly).is_ok());
    }

    #[test]
    fn each_payment_of_a_borrowed_loan_is_at_least_one_centavo() {
        let input = |amount: &str| LoanInput {
            amount: amount.to_owned(),
            ..scheduled_input("300")
        };

        assert!(validate(&input("3.00")).is_ok());
        assert_eq!(
            list_messages(validate(&input("2.99"))),
            message(
                Field::Amount,
                "Enter a larger amount or fewer payments. Each payment has to be at least ₱0.01."
            )
        );
    }

    #[test]
    fn every_invalid_field_is_reported_in_the_order_of_the_form() {
        let nothing = LoanInput {
            name: " ".to_owned(),
            amount: "0".to_owned(),
            account_id: Some(3),
            date: "2026-12-25".to_owned(),
            is_scheduled: true,
            payment_count: "0".to_owned(),
            next_due_date: String::new(),
            ..installment_input()
        };
        const NO_AMOUNT: &str = "Enter an amount of more than zero.";
        const NO_NAME: &str = "Enter a name.";

        let expect = |errors: &[(Field, &str)]| -> Vec<(Field, String)> {
            errors
                .iter()
                .map(|(field, text)| (*field, (*text).to_owned()))
                .collect()
        };
        assert_eq!(
            list_messages(validate(&nothing)),
            expect(&[
                (Field::Name, NO_NAME),
                (Field::Amount, NO_AMOUNT),
                (Field::PaymentCount, COUNT_MESSAGE),
                (Field::NextDueDate, "Enter a date that exists."),
            ])
        );
        let personal = [
            (Field::Amount, NO_AMOUNT),
            (Field::Name, NO_NAME),
            (Field::Account, "Choose an account."),
            (Field::Date, "The date cannot be in the future."),
            (Field::PaymentCount, COUNT_MESSAGE),
        ];
        for (kind, count) in [(LoanType::Borrowed, 5), (LoanType::Lent, 4)] {
            let input = LoanInput {
                kind,
                ..nothing.clone()
            };
            assert_eq!(list_messages(validate(&input)), expect(&personal[..count]));
        }
    }

    #[test]
    fn a_personal_loan_is_from_1900_or_later_and_not_in_the_future() {
        for (date, expected) in [
            ("", "Enter a date that exists."),
            ("2026-02-30", "Enter a date that exists."),
            ("1899-12-31", "Enter a date from January 1, 1900 or later."),
            ("2026-12-25", "The date cannot be in the future."),
            ("10000-01-01", "The date cannot be in the future."),
        ] {
            for input in [borrowed_input(), lent_input()] {
                let input = LoanInput {
                    date: date.to_owned(),
                    ..input
                };
                assert_eq!(
                    list_messages(validate(&input)),
                    message(Field::Date, expected),
                    "{date}"
                );
            }
        }
    }

    #[test]
    fn only_a_loan_from_the_day_on_which_its_form_was_opened_changes_a_balance() {
        for (date, opened_on, expected) in [
            ("2026-12-24", "2026-12-24", true),
            ("2026-12-23", "2026-12-24", false),
            // Opened before midnight, and saved after it
            ("2026-12-23", "2026-12-23", true),
            ("2026-12-24", "2026-12-23", false),
            // What cannot be the day on which it was opened counts as today
            ("2026-12-24", "2026-12-25", true),
            ("2026-12-24", "", true),
            ("2026-12-24", "2026-02-30", true),
            ("2026-12-23", "yesterday", false),
        ] {
            for input in [borrowed_input(), lent_input()] {
                let input = LoanInput {
                    date: date.to_owned(),
                    opened_on: opened_on.to_owned(),
                    ..input
                };
                assert_eq!(
                    validate(&input).unwrap().changes_balance,
                    expected,
                    "{date}, opened on {opened_on:?}"
                );
            }
        }
    }

    #[test]
    fn lending_from_today_needs_enough_money() {
        let lend = |amount: &str, date: &str, wallet_centavos| {
            let input = LoanInput {
                amount: amount.to_owned(),
                date: date.to_owned(),
                ..lent_input()
            };
            list_messages(validate_loan_input(
                &input,
                None,
                &accounts_with(wallet_centavos, 0),
                today(),
            ))
        };

        assert_eq!(lend("500", "2026-12-24", 50_000), []);
        assert_eq!(
            lend("500.01", "2026-12-24", 50_000),
            message(
                Field::Balance,
                "This is more than the account has. Enter ₱500.00 or less, or choose another account."
            )
        );
        assert_eq!(
            lend("500", "2026-12-24", 0),
            message(
                Field::Account,
                "This account is empty. Choose another one, or log income to it first."
            )
        );
        // The balance already has what an earlier loan took
        assert_eq!(lend("500.01", "2026-12-23", 0), []);
    }

    #[test]
    fn borrowing_needs_no_money() {
        let accounts = accounts_with(-100, 0);

        assert!(validate_loan_input(&borrowed_input(), None, &accounts, today()).is_ok());
    }

    #[test]
    fn the_preview_has_only_what_can_be_calculated() {
        let preview = |input: LoanInput| {
            let preview = preview_loan_input(&input);
            (
                preview.total_centavos,
                preview.payment_centavos,
                preview.last_payment_centavos,
            )
        };
        let with_amount = |amount: &str, input: LoanInput| LoanInput {
            amount: amount.to_owned(),
            ..input
        };

        assert_eq!(
            preview(installment_input()),
            (Some(1_800_000), Some(150_000), None)
        );
        assert_eq!(
            preview(with_amount("1,000", scheduled_input("3"))),
            (Some(100_000), Some(33_333), Some(33_334))
        );
        assert_eq!(
            preview(with_amount("999", scheduled_input("3"))),
            (Some(99_900), Some(33_300), None)
        );
        assert_eq!(preview(borrowed_input()), (Some(300_000), None, None));
        assert_eq!(preview(lent_input()), (Some(300_000), None, None));
        assert_eq!(preview(scheduled_input("")), (Some(300_000), None, None));
        // Less than a centavo for each
        assert_eq!(
            preview(with_amount("0.02", scheduled_input("3"))),
            (Some(2), None, None)
        );
        for input in [
            with_amount("", installment_input()),
            with_amount("", scheduled_input("3")),
            LoanInput {
                payment_count: "0".to_owned(),
                ..installment_input()
            },
        ] {
            assert_eq!(preview(input), (None, None, None));
        }
        assert_eq!(
            preview(LoanInput {
                payment_count: "3650".to_owned(),
                ..with_amount("999,999,999.99", installment_input())
            }),
            (Some(364_999_999_996_350), Some(MAX_AMOUNT_CENTAVOS), None)
        );
    }

    #[test]
    fn the_preview_is_the_same_as_the_saved_loan() {
        for input in [
            LoanInput {
                paid_before_count: "0".to_owned(),
                ..installment_input()
            },
            scheduled_input("7"),
            borrowed_input(),
            lent_input(),
        ] {
            let loan = list_loans(&[saved(&input, Vec::new())], today()).remove(0);
            let preview = preview_loan_input(&input);
            assert_eq!(preview.total_centavos, Some(loan.total_centavos));
            assert_eq!(preview.payment_centavos, loan.next_payment_centavos);
        }
    }

    #[test]
    fn a_scheduled_payment_has_exactly_what_is_due() {
        let loan = saved(
            &LoanInput {
                amount: "1,000".to_owned(),
                ..scheduled_input("3")
            },
            vec![payment_sum(LoanMovement::Payment, 2, 66_666)],
        );
        let input = PaymentInput {
            // There is no field for it
            amount: "5".to_owned(),
            ..payment_input(33_334)
        };

        let entry = pay(&input, &loan, 33_334).unwrap();

        assert_eq!(entry.amount_centavos, 33_334);
        assert_eq!(entry.account_id, 1);
        assert_eq!(entry.note, None);
        assert_eq!(entry.occurred_at.date(), today());
        assert_eq!(entry.occurred_at.format("%H:%M").to_string(), "18:30");
        assert_eq!(
            entry.kind,
            EntryKind::Loan {
                movement: LoanMovement::Payment,
                loan_id: 12
            }
        );
        assert_eq!(
            list_messages(pay(&input, &loan, 33_333)),
            message(
                Field::Account,
                "This account has less than ₱333.34. Choose another one."
            )
        );
        assert_eq!(
            list_messages(pay(&input, &loan, 0)),
            message(
                Field::Account,
                "This account is empty. Choose another one, or log income to it first."
            )
        );
    }

    #[test]
    fn a_payment_without_a_schedule_is_at_most_what_is_left() {
        let input = |amount: &str| PaymentInput {
            amount: amount.to_owned(),
            ..payment_input(30_000)
        };
        let borrowed = saved(
            &borrowed_input(),
            vec![payment_sum(LoanMovement::Payment, 1, 270_000)],
        );
        let lent = saved(
            &lent_input(),
            vec![payment_sum(LoanMovement::Repayment, 2, 270_000)],
        );

        for loan in [&borrowed, &lent] {
            for (amount, centavos) in [("0.01", 1), ("300", 30_000)] {
                assert_eq!(
                    pay(&input(amount), loan, 30_000).unwrap().amount_centavos,
                    centavos
                );
            }
            for (amount, expected) in [
                ("300.01", "Only ₱300.00 is left. Enter that or less."),
                ("0", "Enter an amount of more than zero."),
                ("", "Enter an amount."),
            ] {
                assert_eq!(
                    list_messages(pay(&input(amount), loan, 30_000)),
                    message(Field::Amount, expected)
                );
            }
        }
        assert_eq!(
            list_messages(pay(&input("300"), &borrowed, 29_999)),
            message(
                Field::Balance,
                "This is more than the account has. Enter ₱299.99 or less, or choose another account."
            )
        );
        // What comes in has no limit
        let received = pay(&input("300"), &lent, -5).unwrap();
        assert_eq!(
            received.kind,
            EntryKind::Loan {
                movement: LoanMovement::Repayment,
                loan_id: 12
            }
        );
    }

    #[test]
    fn a_payment_needs_what_was_shown_to_be_right() {
        const CHANGED: &str =
            "This loan has changed since you opened this. Close it and look at the loan again.";
        let open = saved(&borrowed_input(), Vec::new());
        let paid = saved(
            &borrowed_input(),
            vec![payment_sum(LoanMovement::Payment, 1, 300_000)],
        );

        for (loan, shown_left_centavos) in [
            (&open, 299_999),
            (&open, 300_001),
            (&open, 0),
            (&paid, 0),
            (&paid, 300_000),
        ] {
            let input = PaymentInput {
                amount: "1".to_owned(),
                ..payment_input(shown_left_centavos)
            };
            match pay(&input, loan, 300_000) {
                Err(CommandError::NotFound { message }) => assert_eq!(message, CHANGED),
                other => panic!("expected that it has changed, got {other:?}"),
            }
        }
    }

    #[test]
    fn a_payment_has_a_date_from_that_of_its_personal_loan_to_today() {
        let input = |date: &str| PaymentInput {
            amount: "1".to_owned(),
            date: date.to_owned(),
            ..payment_input(300_000)
        };
        let borrowed = saved(
            &LoanInput {
                date: "2026-12-20".to_owned(),
                ..borrowed_input()
            },
            Vec::new(),
        );

        for date in ["2026-12-20", "2026-12-24"] {
            assert!(pay(&input(date), &borrowed, 100).is_ok(), "{date}");
        }
        for (date, expected) in [
            ("", "Enter a date that exists."),
            ("1899-12-31", "Enter a date from January 1, 1900 or later."),
            (
                "2026-12-19",
                "The date cannot be before the loan, which is from Dec 20, 2026.",
            ),
            ("2026-12-25", "The date cannot be in the future."),
        ] {
            assert_eq!(
                list_messages(pay(&input(date), &borrowed, 100)),
                message(Field::Date, expected),
                "{date}"
            );
        }

        // An installment loan has no date of its own
        let installment = saved(&installment_input(), Vec::new());
        let early = PaymentInput {
            shown_left_centavos: 1_350_000,
            ..input("1900-01-01")
        };
        assert!(pay(&early, &installment, 150_000).is_ok());
    }

    #[test]
    fn every_invalid_field_of_a_payment_is_reported() {
        let input = PaymentInput {
            account_id: None,
            date: String::new(),
            ..payment_input(300_000)
        };

        let account_and_date = [
            (Field::Account, "Choose an account.".to_owned()),
            (Field::Date, "Enter a date that exists.".to_owned()),
        ];
        let scheduled = saved(&scheduled_input("3"), Vec::new());
        assert_eq!(list_messages(pay(&input, &scheduled, 0)), account_and_date);
        let unscheduled = saved(&borrowed_input(), Vec::new());
        let [amount, rest @ ..] = &list_messages(pay(&input, &unscheduled, 0))[..] else {
            panic!("expected errors");
        };
        assert_eq!(*amount, (Field::Amount, "Enter an amount.".to_owned()));
        assert_eq!(rest, account_and_date);
    }
}
