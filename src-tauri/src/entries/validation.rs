//! Turns the form's values into an entry that follows every rule in data-model.md.

use chrono::{Datelike, NaiveDateTime, TimeDelta, Timelike};

use super::model::{Category, EntryDetails, EntryInput, EntryType, OCCURRED_AT_FORMAT};
use crate::error::{CommandError, Field, FieldError};

const MAX_AMOUNT_CENTAVOS: i64 = 99_999_999_999;
const MAX_NOTE_CHARACTERS: usize = 500;
const EARLIEST_YEAR: i32 = 1900;

/// Checks every value, and either returns the entry or reports each invalid field once.
///
/// For an edit, `stored_occurred_at` is the entry's current date and time. It is kept when the user
/// clears both fields, and is always accepted when unchanged.
pub fn validate_entry_input(
    input: &EntryInput,
    stored_occurred_at: Option<NaiveDateTime>,
    now: NaiveDateTime,
) -> Result<EntryDetails, CommandError> {
    let mut errors = Vec::new();
    let amount_centavos = keep_valid(&mut errors, Field::Amount, parse_amount(&input.amount));
    let category = keep_valid(
        &mut errors,
        Field::Category,
        parse_category(input.entry_type, input.category.as_deref()),
    );
    let note = keep_valid(&mut errors, Field::Note, parse_note(&input.note));
    let occurred_at = keep_valid(
        &mut errors,
        Field::DateTime,
        parse_occurred_at(&input.date, &input.time, stored_occurred_at, now),
    );

    match (amount_centavos, category, note, occurred_at) {
        (Some(amount_centavos), Some(category), Some(note), Some(occurred_at)) => {
            Ok(EntryDetails {
                entry_type: input.entry_type,
                amount_centavos,
                category,
                note: note.map(str::to_owned),
                occurred_at,
            })
        }
        _ => Err(CommandError::Validation { fields: errors }),
    }
}

/// Returns a valid value, or adds the message for an invalid one to `errors`.
fn keep_valid<T>(errors: &mut Vec<FieldError>, field: Field, result: Result<T, &str>) -> Option<T> {
    result
        .map_err(|message| {
            errors.push(FieldError {
                field,
                message: message.to_owned(),
            });
        })
        .ok()
}

/// Reads pesos as whole centavos, without the rounding that floating point would bring.
fn parse_amount(text: &str) -> Result<i64, &'static str> {
    const WRONG_FORMAT: &str =
        "Enter an amount with only digits and up to two decimal places, such as 1,250.50.";

    let text = text.trim();
    if text.is_empty() {
        return Err("Enter an amount.");
    }
    let (pesos, decimals) = text.split_once('.').unwrap_or((text, "00"));
    if !is_whole_number(pesos) || !is_digits(decimals) || decimals.len() > 2 {
        return Err(WRONG_FORMAT);
    }

    // "1,250" and "5" become "125050". With only digits left, parsing fails only on huge numbers
    let digits = format!("{}{decimals:0<2}", pesos.replace(',', ""));
    match digits.parse().unwrap_or(i64::MAX) {
        0 => Err("Enter an amount of more than zero."),
        centavos @ 1..=MAX_AMOUNT_CENTAVOS => Ok(centavos),
        _ => Err("Enter an amount of ₱999,999,999.99 or less."),
    }
}

/// Whether the text is all digits, with commas either absent or between every three digits.
fn is_whole_number(text: &str) -> bool {
    match text.split_once(',') {
        None => is_digits(text),
        Some((first_group, other_groups)) => {
            is_digits(first_group)
                && first_group.len() <= 3
                && other_groups
                    .split(',')
                    .all(|group| is_digits(group) && group.len() == 3)
        }
    }
}

fn is_digits(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit())
}

fn parse_category(entry_type: EntryType, key: Option<&str>) -> Result<Category, &'static str> {
    key.and_then(|key| entry_type.find_category(key))
        .ok_or("Choose a category.")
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
            note: String::new(),
            date: String::new(),
            time: String::new(),
        }
    }

    fn validate(input: &EntryInput) -> Result<EntryDetails, CommandError> {
        validate_entry_input(input, None, now())
    }

    fn parse_date_and_time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, OCCURRED_AT_FORMAT).unwrap()
    }

    /// The message for each invalid field, in the order reported.
    fn messages_for(input: &EntryInput) -> Vec<(Field, String)> {
        match validate(input) {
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

        assert_eq!(details.entry_type, EntryType::Expense);
        assert_eq!(details.amount_centavos, 1250);
        assert_eq!(details.category, Category::Food);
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

        let details =
            validate_entry_input(&with_date_and_time("", ""), Some(stored), now()).unwrap();

        assert_eq!(details.occurred_at, stored);
    }

    #[test]
    fn an_edit_accepts_the_stored_date_and_time_even_when_it_would_be_rejected_as_new() {
        for (date, time) in [("2026-12-24", "09:00"), ("1899-12-31", "23:59")] {
            let stored = parse_date_and_time(&format!("{date}T{time}"));

            let details =
                validate_entry_input(&with_date_and_time(date, time), Some(stored), now()).unwrap();

            assert_eq!(details.occurred_at, stored);
        }
    }

    #[test]
    fn an_edit_can_change_the_date_and_time_only_to_a_valid_one() {
        let stored = parse_date_and_time("2026-12-24T09:00");
        let validate_edit =
            |date, time| validate_entry_input(&with_date_and_time(date, time), Some(stored), now());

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

    #[test]
    fn reports_every_invalid_field_at_once_in_form_order() {
        let input = EntryInput {
            amount: String::new(),
            category: None,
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
            [Field::Amount, Field::Category, Field::Note, Field::DateTime]
        );
    }
}
