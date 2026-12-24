//! Turns the form's values into an entry that follows every rule in data-model.md.

use chrono::{Datelike, NaiveDateTime, TimeDelta, Timelike};

use super::model::{Category, EntryDetails, EntryInput, EntryKind, EntryType, OCCURRED_AT_FORMAT};
use crate::accounts::model::Account;
use crate::error::{CommandError, Field, FieldError, keep_valid};
use crate::pesos::{PesosError, format_pesos, parse_pesos};

const MAX_AMOUNT_CENTAVOS: i64 = 99_999_999_999;
const MAX_NOTE_CHARACTERS: usize = 500;
const EARLIEST_YEAR: i32 = 1900;

/// Checks every value against `accounts` and the other rules, and either returns the entry or reports
/// each invalid field once.
///
/// For an edit, `stored` is the entry as it is saved. Its date and time is kept when the user clears both
/// fields, and is always accepted when unchanged. The balances of `accounts` include it.
pub fn validate_entry_input(
    input: &EntryInput,
    accounts: &[Account],
    stored: Option<&EntryDetails>,
    now: NaiveDateTime,
) -> Result<EntryDetails, CommandError> {
    let mut errors = Vec::new();
    let stored_type = stored.map(|details| details.kind.entry_type());
    let entry_type = keep_valid(
        &mut errors,
        Field::EntryType,
        check_entry_type(input.entry_type, stored_type),
    );
    let limit = match entry_type {
        Some(EntryType::Expense | EntryType::Transfer) => {
            find_account(accounts, input.account_id).map(|account| find_limit(account, stored))
        }
        Some(EntryType::Income | EntryType::Adjustment) | None => None,
    };
    let amount_centavos = keep_valid(&mut errors, Field::Amount, parse_amount(&input.amount))
        .and_then(|centavos| {
            keep_valid(&mut errors, Field::Balance, check_balance(centavos, limit))
        });
    let kind_and_account = entry_type
        .and_then(|entry_type| parse_kind(&mut errors, entry_type, input, accounts, limit));
    let note = keep_valid(&mut errors, Field::Note, parse_note(&input.note));
    let occurred_at = keep_valid(
        &mut errors,
        Field::DateTime,
        parse_occurred_at(
            &input.date,
            &input.time,
            stored.map(|details| details.occurred_at),
            now,
        ),
    );

    match (kind_and_account, amount_centavos, note, occurred_at) {
        (Some((kind, account_id)), Some(amount_centavos), Some(note), Some(occurred_at)) => {
            Ok(EntryDetails {
                kind,
                amount_centavos,
                account_id,
                note: note.map(str::to_owned),
                occurred_at,
            })
        }
        _ => Err(CommandError::Validation { fields: errors }),
    }
}

/// Income and expenses can change into each other, but not into a transfer or back. A balance adjustment is not
/// for this form at all.
fn check_entry_type(
    entry_type: EntryType,
    stored: Option<EntryType>,
) -> Result<EntryType, &'static str> {
    let is_transfer = |entry_type| entry_type == EntryType::Transfer;
    if [Some(entry_type), stored].contains(&Some(EntryType::Adjustment)) {
        return Err(
            "A balance adjustment can only be made by editing an account, and cannot be changed.",
        );
    }
    match stored {
        Some(stored) if is_transfer(stored) != is_transfer(entry_type) => {
            Err("A transfer cannot be changed into income or an expense, or the other way round.")
        }
        _ => Ok(entry_type),
    }
}

/// The most centavos that an expense or transfer can take from an account: what it has without the stored
/// entry. What that one already takes from it is always accepted again, so that it can still be corrected when
/// the account is negative.
fn find_limit(account: &Account, stored: Option<&EntryDetails>) -> i64 {
    let stored_change = stored.map_or(0, |details| details.change_to(account.id));
    let already_taken = -stored_change.min(0);
    (account.balance_centavos - stored_change).max(already_taken)
}

/// An account without anything to take is reported instead of the amount, because no amount would do.
fn check_balance(centavos: i64, limit: Option<i64>) -> Result<i64, String> {
    match limit {
        Some(limit) if limit > 0 && centavos > limit => Err(format!(
            "This is more than the account has. Enter {} or less, or choose another account.",
            format_pesos(limit)
        )),
        _ => Ok(centavos),
    }
}

/// Returns the ID of the account that the money comes from or goes to. `limit` is the most that can be taken
/// from it, or none for income.
fn check_account(account: &Account, limit: Option<i64>) -> Result<i64, String> {
    match limit {
        Some(..=0) => Err(account.empty_message.clone().unwrap_or_else(|| {
            "Without this entry, this account is empty. Choose another one.".to_owned()
        })),
        _ => Ok(account.id),
    }
}

/// Reads what depends on the type: the category and account, or both accounts of a transfer. `limit` is the
/// most that can be taken from the account, or none for income.
fn parse_kind(
    errors: &mut Vec<FieldError>,
    entry_type: EntryType,
    input: &EntryInput,
    accounts: &[Account],
    limit: Option<i64>,
) -> Option<(EntryKind, i64)> {
    let make_kind: fn(Category) -> EntryKind = match entry_type {
        EntryType::Income => |category| EntryKind::Income { category },
        EntryType::Expense => |category| EntryKind::Expense { category },
        EntryType::Transfer => return parse_transfer(errors, input, accounts, limit),
        EntryType::Adjustment => return None,
    };
    let category = keep_valid(
        errors,
        Field::Category,
        parse_category(entry_type, input.category.as_deref()),
    );
    let account_id = keep_valid(
        errors,
        Field::Account,
        find_account(accounts, input.account_id)
            .ok_or_else(|| "Choose an account.".to_owned())
            .and_then(|account| check_account(account, limit)),
    );
    category.map(make_kind).zip(account_id)
}

fn parse_transfer(
    errors: &mut Vec<FieldError>,
    input: &EntryInput,
    accounts: &[Account],
    limit: Option<i64>,
) -> Option<(EntryKind, i64)> {
    let account_id = keep_valid(
        errors,
        Field::Account,
        find_account(accounts, input.account_id)
            .ok_or_else(|| "Choose the account the money comes from.".to_owned())
            .and_then(|account| check_account(account, limit)),
    );
    let to_account_id = keep_valid(
        errors,
        Field::ToAccount,
        match find_account(accounts, input.to_account_id) {
            None => Err("Choose the account the money goes to."),
            Some(account) if Some(account.id) == input.account_id => {
                Err("Choose a different account from the one the money comes from.")
            }
            Some(account) => Ok(account.id),
        },
    );
    to_account_id
        .map(|to_account_id| EntryKind::Transfer { to_account_id })
        .zip(account_id)
}

fn parse_amount(text: &str) -> Result<i64, &'static str> {
    match parse_pesos(text) {
        Err(PesosError::Missing) => Err("Enter an amount."),
        Err(PesosError::WrongFormat) => {
            Err("Enter an amount with only digits and up to two decimal places, such as 1,250.50.")
        }
        Ok(0) => Err("Enter an amount of more than zero."),
        Ok(centavos @ 1..=MAX_AMOUNT_CENTAVOS) => Ok(centavos),
        Ok(_) => Err("Enter an amount of ₱999,999,999.99 or less."),
    }
}

fn parse_category(entry_type: EntryType, key: Option<&str>) -> Result<Category, &'static str> {
    key.and_then(|key| entry_type.find_category(key))
        .ok_or("Choose a category.")
}

/// The account that has the given ID, if there is one.
fn find_account(accounts: &[Account], id: Option<i64>) -> Option<&Account> {
    accounts.iter().find(|account| Some(account.id) == id)
}

fn parse_note(text: &str) -> Result<Option<&str>, &'static str> {
    let note = text.trim();
    if note.chars().count() > MAX_NOTE_CHARACTERS {
        return Err("Shorten the note to 500 characters or fewer.");
    }
    Ok((!note.is_empty()).then_some(note))
}

/// Reads the date and time. When neither is given, uses the stored one or else the current minute.
fn parse_occurred_at(
    date: &str,
    time: &str,
    stored: Option<NaiveDateTime>,
    now: NaiveDateTime,
) -> Result<NaiveDateTime, &'static str> {
    if date.is_empty() && time.is_empty() {
        return Ok(stored.unwrap_or_else(|| start_of_minute(now)));
    }
    if date.is_empty() || time.is_empty() {
        return Err("Enter both a date and a time, or clear both.");
    }

    let occurred_at = NaiveDateTime::parse_from_str(&format!("{date}T{time}"), OCCURRED_AT_FORMAT)
        .map_err(|_| "Enter a complete date and time that exist, or clear both.")?;
    if Some(occurred_at) == stored {
        return Ok(occurred_at);
    }
    if occurred_at.year() < EARLIEST_YEAR {
        return Err("Enter a date from January 1, 1900 or later.");
    }
    if occurred_at > now {
        return Err("The date and time cannot be in the future.");
    }
    Ok(occurred_at)
}

fn start_of_minute(moment: NaiveDateTime) -> NaiveDateTime {
    moment
        - TimeDelta::seconds(moment.second().into())
        - TimeDelta::nanoseconds(moment.nanosecond().into())
}

#[cfg(test)]
mod tests {
    use chrono::NaiveDate;

    use super::*;
    use crate::accounts::model::{AccountType, describe_empty};

    /// 6:30 PM and 45.5 seconds on December 23, 2026
    fn now() -> NaiveDateTime {
        NaiveDate::from_ymd_opt(2026, 12, 23)
            .unwrap()
            .and_hms_milli_opt(18, 30, 45, 500)
            .unwrap()
    }

    fn expense_input() -> EntryInput {
        EntryInput {
            entry_type: EntryType::Expense,
            amount: "12.50".to_owned(),
            category: Some("food".to_owned()),
            account_id: Some(1),
            to_account_id: None,
            note: String::new(),
            date: String::new(),
            time: String::new(),
        }
    }

    /// From "GCash" to "Wallet".
    fn transfer_input() -> EntryInput {
        EntryInput {
            entry_type: EntryType::Transfer,
            category: None,
            account_id: Some(2),
            to_account_id: Some(1),
            ..expense_input()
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

    /// Both with enough for every amount.
    fn accounts() -> Vec<Account> {
        accounts_with(MAX_AMOUNT_CENTAVOS, MAX_AMOUNT_CENTAVOS)
    }

    fn validate(input: &EntryInput) -> Result<EntryDetails, CommandError> {
        validate_entry_input(input, &accounts(), None, now())
    }

    /// An expense that was saved with this date and time.
    fn stored_expense(occurred_at: NaiveDateTime) -> EntryDetails {
        EntryDetails {
            occurred_at,
            ..validate(&expense_input()).unwrap()
        }
    }

    fn parse_date_and_time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, OCCURRED_AT_FORMAT).unwrap()
    }

    /// The message for each invalid field, in the order reported.
    fn messages_for(input: &EntryInput) -> Vec<(Field, String)> {
        messages_in(validate(input))
    }

    fn messages_in(result: Result<EntryDetails, CommandError>) -> Vec<(Field, String)> {
        match result {
            Err(CommandError::Validation { fields }) => fields
                .into_iter()
                .map(|error| (error.field, error.message))
                .collect(),
            Err(other) => panic!("expected a validation error, got {other:?}"),
            Ok(_) => Vec::new(),
        }
    }

    fn assert_rejects(input: &EntryInput, field: Field, expected_text: &str) {
        let messages = messages_for(input);
        assert_eq!(messages.len(), 1, "{input:?} gave {messages:?}");
        assert_eq!(messages[0].0, field);
        assert!(
            messages[0].1.contains(expected_text),
            "{:?} does not contain {expected_text:?}",
            messages[0].1
        );
    }

    #[test]
    fn accepts_an_entry_with_only_the_required_fields() {
        let details = validate(&expense_input()).unwrap();

        assert_eq!(
            details.kind,
            EntryKind::Expense {
                category: Category::Food
            }
        );
        assert_eq!(details.amount_centavos, 1250);
        assert_eq!(details.note, None);
    }

    #[test]
    fn reads_amounts_exactly() {
        let cases = [
            ("0.01", 1),
            ("0.1", 10),
            ("1", 100),
            ("12.5", 1250),
            ("007", 700),
            ("2,000.50", 200_050),
            ("2000.50", 200_050),
            ("1,234,567.89", 123_456_789),
            ("  12.50\t", 1250),
            ("999,999,999.99", 99_999_999_999),
            ("999999999.99", 99_999_999_999),
        ];
        for (amount, expected) in cases {
            let input = EntryInput {
                amount: amount.to_owned(),
                ..expense_input()
            };
            assert_eq!(
                validate(&input).map(|details| details.amount_centavos),
                Ok(expected),
                "{amount:?}"
            );
        }
    }

    #[test]
    fn rejects_amounts_and_says_how_to_fix_them() {
        let cases = [
            ("", "Enter an amount"),
            ("   ", "Enter an amount"),
            ("0", "more than zero"),
            ("0.00", "more than zero"),
            ("1,000,000,000", "₱999,999,999.99"),
            ("999999999.999", "two decimal places"),
            ("99999999999999999999999999", "₱999,999,999.99"),
            ("12.505", "two decimal places"),
            ("12.", "two decimal places"),
            (".50", "two decimal places"),
            (".", "two decimal places"),
            ("-5", "only digits"),
            ("+5", "only digits"),
            ("₱5", "only digits"),
            ("12a", "only digits"),
            ("1 000", "only digits"),
            ("1e3", "only digits"),
            ("20,00", "only digits"),
            ("1,0000", "only digits"),
            ("1234,567", "only digits"),
            (",100", "only digits"),
            ("1,,000", "only digits"),
            ("1.5.5", "only digits"),
            ("1.50,0", "only digits"),
            ("١٢", "only digits"),
        ];
        for (amount, expected_text) in cases {
            let input = EntryInput {
                amount: amount.to_owned(),
                ..expense_input()
            };
            assert_rejects(&input, Field::Amount, expected_text);
        }
    }

    #[test]
    fn rejects_a_category_that_is_missing_or_does_not_fit_the_type() {
        for category in [None, Some(""), Some("salary"), Some("Food"), Some("pets")] {
            let input = EntryInput {
                category: category.map(str::to_owned),
                ..expense_input()
            };
            assert_rejects(&input, Field::Category, "Choose a category");
        }
    }

    #[test]
    fn rejects_an_account_that_is_missing_or_does_not_exist() {
        for account_id in [None, Some(3), Some(0), Some(-1)] {
            let input = EntryInput {
                account_id,
                ..expense_input()
            };
            assert_rejects(&input, Field::Account, "Choose an account.");
        }
    }

    #[test]
    fn keeps_an_account_that_exists() {
        for account_id in [1, 2] {
            let input = EntryInput {
                account_id: Some(account_id),
                ..expense_input()
            };
            assert_eq!(validate(&input).unwrap().account_id, account_id);
        }
    }

    #[test]
    fn income_and_expenses_ignore_the_account_a_transfer_goes_to() {
        for to_account_id in [Some(1), Some(2), Some(99)] {
            let input = EntryInput {
                to_account_id,
                ..expense_input()
            };
            assert_eq!(validate(&input), validate(&expense_input()));
        }
    }

    #[test]
    fn accepts_a_transfer_and_ignores_its_category() {
        for category in [None, Some("food"), Some("salary"), Some("pets")] {
            let input = EntryInput {
                category: category.map(str::to_owned),
                ..transfer_input()
            };

            let details = validate(&input).unwrap();

            assert_eq!(details.kind, EntryKind::Transfer { to_account_id: 1 });
            assert_eq!(details.account_id, 2);
            assert_eq!(details.amount_centavos, 1250);
        }
    }

    #[test]
    fn rejects_a_transfer_without_two_different_accounts_that_exist() {
        const FROM: (Field, &str) = (Field::Account, "Choose the account the money comes from.");
        const TO: (Field, &str) = (Field::ToAccount, "Choose the account the money goes to.");
        const SAME: (Field, &str) = (
            Field::ToAccount,
            "Choose a different account from the one the money comes from.",
        );
        let cases = [
            (None, Some(1), vec![FROM]),
            (Some(99), Some(1), vec![FROM]),
            (Some(1), None, vec![TO]),
            (Some(1), Some(99), vec![TO]),
            (Some(1), Some(1), vec![SAME]),
            (None, None, vec![FROM, TO]),
            (Some(99), Some(99), vec![FROM, TO]),
            (Some(99), Some(98), vec![FROM, TO]),
        ];
        for (account_id, to_account_id, expected) in cases {
            let messages = messages_for(&EntryInput {
                account_id,
                to_account_id,
                ..transfer_input()
            });
            let messages: Vec<(Field, &str)> = messages
                .iter()
                .map(|(field, message)| (*field, message.as_str()))
                .collect();
            assert_eq!(messages, expected, "{account_id:?} to {to_account_id:?}");
        }
    }

    #[test]
    fn a_transfer_follows_the_same_rules_for_everything_else() {
        let input = EntryInput {
            amount: "0".to_owned(),
            account_id: None,
            to_account_id: None,
            note: "a".repeat(501),
            date: "2026-12-24".to_owned(),
            time: "09:00".to_owned(),
            ..transfer_input()
        };

        let messages = messages_for(&input);

        let fields: Vec<Field> = messages.iter().map(|(field, _)| *field).collect();
        assert_eq!(
            fields,
            [
                Field::Amount,
                Field::Account,
                Field::ToAccount,
                Field::Note,
                Field::DateTime
            ]
        );
        assert!(messages[0].1.contains("more than zero"));
        assert!(messages[4].1.contains("cannot be in the future"));
    }

    #[test]
    fn an_edit_cannot_turn_an_entry_into_a_transfer_or_the_other_way_round() {
        let income_input = EntryInput {
            entry_type: EntryType::Income,
            category: Some("salary".to_owned()),
            ..expense_input()
        };
        for (stored, input, is_allowed) in [
            (expense_input(), income_input.clone(), true),
            (income_input.clone(), expense_input(), true),
            (transfer_input(), transfer_input(), true),
            (expense_input(), transfer_input(), false),
            (income_input.clone(), transfer_input(), false),
            (transfer_input(), expense_input(), false),
            (transfer_input(), income_input, false),
        ] {
            let stored = validate(&stored).unwrap();

            let result = validate_entry_input(&input, &accounts(), Some(&stored), now());

            if is_allowed {
                assert_eq!(result.unwrap().kind.entry_type(), input.entry_type);
            } else {
                assert_eq!(
                    result,
                    Err(CommandError::Validation {
                        fields: vec![FieldError {
                            field: Field::EntryType,
                            message: "A transfer cannot be changed into income or an expense, \
                                      or the other way round."
                                .to_owned(),
                        }]
                    })
                );
            }
        }
    }

    #[test]
    fn a_balance_adjustment_can_be_neither_made_nor_edited_as_an_entry() {
        let adjustment_input = EntryInput {
            entry_type: EntryType::Adjustment,
            ..expense_input()
        };
        let stored_adjustment = EntryDetails {
            kind: EntryKind::Adjustment,
            amount_centavos: -15_000,
            ..stored_expense(parse_date_and_time("2026-12-01T09:05"))
        };
        let stored_transfer = validate(&transfer_input()).unwrap();
        for (input, stored) in [
            (&adjustment_input, None),
            (
                &adjustment_input,
                Some(stored_expense(parse_date_and_time("2026-12-01T09:05"))),
            ),
            (&adjustment_input, Some(stored_transfer)),
            (&adjustment_input, Some(stored_adjustment.clone())),
            (&expense_input(), Some(stored_adjustment.clone())),
            (&income_input(), Some(stored_adjustment.clone())),
            (&transfer_input(), Some(stored_adjustment)),
        ] {
            let result = validate_entry_input(input, &accounts(), stored.as_ref(), now());

            assert_eq!(
                messages_in(result),
                [(
                    Field::EntryType,
                    "A balance adjustment can only be made by editing an account, \
                     and cannot be changed."
                        .to_owned()
                )],
                "{input:?} for {stored:?}"
            );
        }
    }

    #[test]
    fn keeps_the_note_without_surrounding_space() {
        let cases = [
            ("Lunch with Sam", Some("Lunch with Sam")),
            ("  Lunch \n", Some("Lunch")),
            ("Rice\nFish", Some("Rice\nFish")),
            ("", None),
            (" \n\t ", None),
        ];
        for (note, expected) in cases {
            let input = EntryInput {
                note: note.to_owned(),
                ..expense_input()
            };
            assert_eq!(
                validate(&input).unwrap().note.as_deref(),
                expected,
                "{note:?}"
            );
        }
    }

    #[test]
    fn counts_each_note_character_once_after_trimming() {
        // Each of these is one character, but takes up to four bytes
        for character in ["a", "ñ", "\n", "🍚"] {
            let longest = format!("  a{}a  ", character.repeat(498));
            let too_long = format!("a{}a", character.repeat(499));
            let with_note = |note| EntryInput {
                note,
                ..expense_input()
            };

            assert!(validate(&with_note(longest)).is_ok(), "{character:?}");
            assert_rejects(&with_note(too_long), Field::Note, "500 characters");
        }
    }

    #[test]
    fn uses_the_current_minute_without_a_date_and_time() {
        let occurred_at = validate(&expense_input()).unwrap().occurred_at;

        assert_eq!(occurred_at.date(), now().date());
        assert_eq!((occurred_at.hour(), occurred_at.minute()), (18, 30));
        assert_eq!((occurred_at.second(), occurred_at.nanosecond()), (0, 0));
    }

    fn with_date_and_time(date: &str, time: &str) -> EntryInput {
        EntryInput {
            date: date.to_owned(),
            time: time.to_owned(),
            ..expense_input()
        }
    }

    #[test]
    fn records_a_given_date_and_time_up_to_the_current_minute() {
        let cases = [
            ("2026-12-22", "18:30"),
            ("2026-12-23", "00:00"),
            ("2026-12-23", "18:29"),
            ("2026-12-23", "18:30"),
            ("2024-02-29", "12:00"),
            ("1900-01-01", "00:00"),
        ];
        for (date, time) in cases {
            let occurred_at = validate(&with_date_and_time(date, time))
                .map(|details| details.occurred_at.format("%Y-%m-%d %H:%M:%S").to_string());

            assert_eq!(occurred_at, Ok(format!("{date} {time}:00")));
        }
    }

    #[test]
    fn rejects_a_date_and_time_in_the_future() {
        for (date, time) in [
            ("2026-12-23", "18:31"),
            ("2026-12-24", "00:00"),
            ("2027-01-01", "09:00"),
            ("9999-12-31", "23:59"),
        ] {
            assert_rejects(
                &with_date_and_time(date, time),
                Field::DateTime,
                "cannot be in the future",
            );
        }
    }

    #[test]
    fn rejects_a_date_before_1900() {
        for date in ["1899-12-31", "0202-12-23", "0001-01-01"] {
            assert_rejects(
                &with_date_and_time(date, "23:59"),
                Field::DateTime,
                "January 1, 1900",
            );
        }
    }

    #[test]
    fn rejects_a_date_or_time_that_is_incomplete_or_does_not_exist() {
        for (date, time) in [
            ("2026-02-31", "12:00"),
            ("2025-02-29", "12:00"),
            ("2026-13-01", "12:00"),
            ("2026-12-22", "24:00"),
            ("2026-12-22", "12:60"),
            ("incomplete", "12:00"),
            ("2026-12-22", "incomplete"),
            ("incomplete", "incomplete"),
        ] {
            assert_rejects(
                &with_date_and_time(date, time),
                Field::DateTime,
                "complete date and time",
            );
        }
    }

    #[test]
    fn rejects_only_a_date_or_only_a_time() {
        for (date, time) in [
            ("2026-12-22", ""),
            ("", "18:30"),
            ("incomplete", ""),
            ("", "incomplete"),
        ] {
            assert_rejects(
                &with_date_and_time(date, time),
                Field::DateTime,
                "both a date and a time",
            );
        }
    }

    #[test]
    fn an_edit_without_a_date_and_time_keeps_the_stored_one() {
        let stored = parse_date_and_time("2026-12-22T18:30");

        let details = validate_entry_input(
            &with_date_and_time("", ""),
            &accounts(),
            Some(&stored_expense(stored)),
            now(),
        )
        .unwrap();

        assert_eq!(details.occurred_at, stored);
    }

    #[test]
    fn an_edit_accepts_the_stored_date_and_time_even_when_it_would_be_rejected_as_new() {
        for (date, time) in [("2026-12-24", "09:00"), ("1899-12-31", "23:59")] {
            let stored = parse_date_and_time(&format!("{date}T{time}"));

            let details = validate_entry_input(
                &with_date_and_time(date, time),
                &accounts(),
                Some(&stored_expense(stored)),
                now(),
            )
            .unwrap();

            assert_eq!(details.occurred_at, stored);
        }
    }

    #[test]
    fn an_edit_can_change_the_date_and_time_only_to_a_valid_one() {
        let stored = parse_date_and_time("2026-12-24T09:00");
        let validate_edit = |date, time| {
            validate_entry_input(
                &with_date_and_time(date, time),
                &accounts(),
                Some(&stored_expense(stored)),
                now(),
            )
        };

        assert_eq!(
            validate_edit("2026-12-20", "08:00").map(|details| details.occurred_at),
            Ok(parse_date_and_time("2026-12-20T08:00"))
        );
        for (date, time) in [
            ("2026-12-24", "09:01"),
            ("2026-12-24", ""),
            ("", "09:00"),
            ("1899-12-31", "23:59"),
        ] {
            assert!(validate_edit(date, time).is_err(), "{date} {time}");
        }
    }

    const EMPTY: &str = "This account is empty. Choose another one, or log income to it first.";
    const EMPTY_WITHOUT_ENTRY: &str =
        "Without this entry, this account is empty. Choose another one.";

    fn too_much(limit: &str) -> String {
        format!(
            "This is more than the account has. Enter {limit} or less, or choose another account."
        )
    }

    fn income_input() -> EntryInput {
        EntryInput {
            entry_type: EntryType::Income,
            category: Some("salary".to_owned()),
            ..expense_input()
        }
    }

    fn with_amount(amount: &str, input: EntryInput) -> EntryInput {
        EntryInput {
            amount: amount.to_owned(),
            ..input
        }
    }

    #[test]
    fn an_expense_or_transfer_cannot_take_more_than_the_account_has() {
        // Both take ₱12.50, the transfer from "GCash"
        for (balance_centavos, expected) in [
            (-1, Some((Field::Account, EMPTY.to_owned()))),
            (0, Some((Field::Account, EMPTY.to_owned()))),
            (1, Some((Field::Balance, too_much("₱0.01")))),
            (1249, Some((Field::Balance, too_much("₱12.49")))),
            (1250, None),
            (1251, None),
        ] {
            let expected: Vec<_> = expected.into_iter().collect();
            for (input, accounts) in [
                (expense_input(), accounts_with(balance_centavos, 0)),
                (transfer_input(), accounts_with(0, balance_centavos)),
            ] {
                let result = validate_entry_input(&input, &accounts, None, now());
                assert_eq!(messages_in(result), expected, "{input:?}");
            }
        }
    }

    #[test]
    fn the_limit_is_written_with_commas() {
        for (balance_centavos, limit) in [
            (99_999, "₱999.99"),
            (100_000, "₱1,000.00"),
            (123_456_705, "₱1,234,567.05"),
        ] {
            let result = validate_entry_input(
                &with_amount("999999999.99", expense_input()),
                &accounts_with(balance_centavos, 0),
                None,
                now(),
            );
            assert_eq!(messages_in(result), [(Field::Balance, too_much(limit))]);
        }
    }

    #[test]
    fn money_can_always_be_added_to_an_empty_account() {
        for balance_centavos in [-3_000, 0] {
            for (input, accounts) in [
                (income_input(), accounts_with(balance_centavos, 0)),
                (transfer_input(), accounts_with(balance_centavos, 1250)),
            ] {
                assert!(validate_entry_input(&input, &accounts, None, now()).is_ok());
            }
        }
    }

    #[test]
    fn an_empty_account_is_reported_with_every_other_invalid_field() {
        let input = EntryInput {
            category: None,
            ..with_amount("", expense_input())
        };
        let same_account = EntryInput {
            to_account_id: Some(2),
            ..transfer_input()
        };
        for (input, expected) in [
            (input, vec![Field::Amount, Field::Category, Field::Account]),
            (same_account, vec![Field::Account, Field::ToAccount]),
        ] {
            let result = validate_entry_input(&input, &accounts_with(0, 0), None, now());
            let fields: Vec<Field> = messages_in(result)
                .iter()
                .map(|(field, _)| *field)
                .collect();
            assert_eq!(fields, expected);
        }
    }

    /// The balances are those that include the stored entry.
    #[test]
    fn an_edit_can_take_what_the_account_has_without_the_stored_entry() {
        let from_gcash = || EntryInput {
            account_id: Some(2),
            ..expense_input()
        };
        let to_gcash = || EntryInput {
            account_id: Some(1),
            to_account_id: Some(2),
            ..transfer_input()
        };
        let too_much = |limit| Some((Field::Balance, too_much(limit)));
        let empty = |message: &str| Some((Field::Account, message.to_owned()));
        // Every stored amount is ₱12.50
        for (name, stored, wallet, gcash, input, expected) in [
            ("same", expense_input(), 0, 0, expense_input(), None),
            (
                "less",
                expense_input(),
                0,
                0,
                with_amount("5", expense_input()),
                None,
            ),
            (
                "more, still there",
                expense_input(),
                100,
                0,
                with_amount("13.50", expense_input()),
                None,
            ),
            (
                "more",
                expense_input(),
                100,
                0,
                with_amount("13.51", expense_input()),
                too_much("₱13.50"),
            ),
            // The account was negative before this rule, or since its income was deleted
            (
                "same, negative",
                expense_input(),
                -50_000,
                0,
                expense_input(),
                None,
            ),
            (
                "more, negative",
                expense_input(),
                -50_000,
                0,
                with_amount("12.51", expense_input()),
                too_much("₱12.50"),
            ),
            ("moved", expense_input(), 0, 1250, from_gcash(), None),
            (
                "moved, too much",
                expense_input(),
                0,
                1249,
                from_gcash(),
                too_much("₱12.49"),
            ),
            (
                "moved to an empty one",
                expense_input(),
                0,
                0,
                from_gcash(),
                empty(EMPTY),
            ),
            (
                "income stays",
                income_input(),
                -50_000,
                0,
                income_input(),
                None,
            ),
            (
                "income to expense",
                income_input(),
                2500,
                0,
                expense_input(),
                None,
            ),
            (
                "income to expense, too much",
                income_input(),
                2499,
                0,
                expense_input(),
                too_much("₱12.49"),
            ),
            (
                "income to expense, nothing else",
                income_input(),
                1250,
                0,
                expense_input(),
                empty(EMPTY_WITHOUT_ENTRY),
            ),
            (
                "income to expense, negative",
                income_input(),
                -1,
                0,
                expense_input(),
                empty(EMPTY),
            ),
            (
                "same transfer",
                transfer_input(),
                1250,
                -50_000,
                transfer_input(),
                None,
            ),
            (
                "transfer turned around",
                transfer_input(),
                2500,
                0,
                to_gcash(),
                None,
            ),
            (
                "transfer turned around, nothing else",
                transfer_input(),
                1250,
                0,
                to_gcash(),
                empty(EMPTY_WITHOUT_ENTRY),
            ),
        ] {
            let stored = validate(&stored).unwrap();

            let result =
                validate_entry_input(&input, &accounts_with(wallet, gcash), Some(&stored), now());

            assert_eq!(messages_in(result), Vec::from_iter(expected), "{name}");
        }
    }

    #[test]
    fn reports_every_invalid_field_at_once_in_form_order() {
        let input = EntryInput {
            amount: String::new(),
            category: None,
            account_id: None,
            note: "a".repeat(501),
            date: "2026-12-23".to_owned(),
            ..expense_input()
        };

        let fields: Vec<Field> = messages_for(&input)
            .into_iter()
            .map(|(field, _)| field)
            .collect();
        assert_eq!(
            fields,
            [
                Field::Amount,
                Field::Category,
                Field::Account,
                Field::Note,
                Field::DateTime
            ]
        );
    }
}
