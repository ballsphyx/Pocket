//! Reading and writing dates, for budgets and loans alike.

use chrono::{Datelike, NaiveDate};
use rusqlite::Row;
use serde::Serializer;

use crate::database::read_known_text;

/// How a date is stored and sent to the frontend.
pub const DATE_FORMAT: &str = "%Y-%m-%d";
/// The years that a budget or loan can be in.
pub const EARLIEST_YEAR: i32 = 1900;
pub const LATEST_YEAR: i32 = 9999;

/// Why a text is not a date that the app accepts.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DateError {
    NotADate,
    TooEarly,
    TooLate,
}

/// Reads a date as the browser's own field gives it, which allows years with more than four digits.
pub fn parse_date(text: &str) -> Result<NaiveDate, DateError> {
    let is_number = |part: &str| part.bytes().all(|byte| byte.is_ascii_digit());
    let mut parts = text.split('-');
    let (Some(year), Some(month), Some(day), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return Err(DateError::NotADate);
    };
    if year.len() < 4 || month.len() != 2 || day.len() != 2 {
        return Err(DateError::NotADate);
    }
    if ![year, month, day].into_iter().all(is_number) {
        return Err(DateError::NotADate);
    }
    // Only a year with too many digits for a number cannot be read here
    match year.parse() {
        Ok(..EARLIEST_YEAR) => Err(DateError::TooEarly),
        Ok(year @ EARLIEST_YEAR..=LATEST_YEAR) => match (month.parse(), day.parse()) {
            (Ok(month), Ok(day)) => {
                NaiveDate::from_ymd_opt(year, month, day).ok_or(DateError::NotADate)
            }
            _ => Err(DateError::NotADate),
        },
        _ => Err(DateError::TooLate),
    }
}

/// Reads a date that can be on any day the app knows, or says how to fix it.
pub fn parse_any_date(text: &str, not_a_date: &'static str) -> Result<NaiveDate, &'static str> {
    parse_date(text).map_err(|error| match error {
        DateError::NotADate => not_a_date,
        DateError::TooEarly | DateError::TooLate => {
            "Enter a date from January 1, 1900 to December 31, 9999."
        }
    })
}

/// Reads a date that is not after `today`, or says how to fix it.
pub fn parse_past_date(text: &str, today: NaiveDate) -> Result<NaiveDate, &'static str> {
    const IN_THE_FUTURE: &str = "The date cannot be in the future.";
    match parse_date(text) {
        Ok(date) if date > today => Err(IN_THE_FUTURE),
        Ok(date) => Ok(date),
        Err(DateError::NotADate) => Err("Enter a date that exists."),
        Err(DateError::TooEarly) => Err("Enter a date from January 1, 1900 or later."),
        Err(DateError::TooLate) => Err(IN_THE_FUTURE),
    }
}

/// Whether the app can store and show this date.
pub fn is_in_time(date: NaiveDate) -> bool {
    date.year() <= LATEST_YEAR
}

/// Writes a date like the frontend does, such as Dec 24, 2026.
pub fn describe_date(date: NaiveDate) -> String {
    date.format("%b %-d, %Y").to_string()
}

pub fn write_date(date: NaiveDate) -> String {
    date.format(DATE_FORMAT).to_string()
}

pub fn read_date(row: &Row<'_>, column: &str) -> Result<NaiveDate, rusqlite::Error> {
    read_known_text(row, column, |text| {
        NaiveDate::parse_from_str(text, DATE_FORMAT).ok()
    })
}

pub fn serialize_date<S: Serializer>(date: &NaiveDate, serializer: S) -> Result<S::Ok, S::Error> {
    serializer.collect_str(&date.format(DATE_FORMAT))
}

pub fn serialize_optional_date<S: Serializer>(
    date: &Option<NaiveDate>,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    match date {
        Some(date) => serialize_date(date, serializer),
        None => serializer.serialize_none(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(year: i32, month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(year, month, day).unwrap()
    }

    #[test]
    fn reads_every_date_that_exists_from_1900_to_9999() {
        for (text, expected) in [
            ("1900-01-01", day(1900, 1, 1)),
            ("2028-02-29", day(2028, 2, 29)),
            ("9999-12-31", day(9999, 12, 31)),
        ] {
            assert_eq!(parse_date(text), Ok(expected));
        }
    }

    #[test]
    fn says_why_a_text_is_not_a_date() {
        for (text, expected) in [
            ("", DateError::NotADate),
            ("incomplete", DateError::NotADate),
            ("2026-02-30", DateError::NotADate),
            ("2027-02-29", DateError::NotADate),
            ("2026-12-1", DateError::NotADate),
            ("+2026-12-01", DateError::NotADate),
            ("2026-12-01T00:00", DateError::NotADate),
            ("1899-12-31", DateError::TooEarly),
            ("0001-01-01", DateError::TooEarly),
            ("10000-01-01", DateError::TooLate),
            ("99999999999999-01-01", DateError::TooLate),
        ] {
            assert_eq!(parse_date(text), Err(expected), "{text:?}");
        }
    }

    #[test]
    fn a_past_date_can_be_today_but_not_later() {
        let today = day(2026, 12, 24);
        for (text, expected) in [
            ("2026-12-24", Ok(today)),
            ("1900-01-01", Ok(day(1900, 1, 1))),
            ("2026-12-25", Err("The date cannot be in the future.")),
            ("10000-01-01", Err("The date cannot be in the future.")),
            (
                "1899-12-31",
                Err("Enter a date from January 1, 1900 or later."),
            ),
            ("", Err("Enter a date that exists.")),
        ] {
            assert_eq!(parse_past_date(text, today), expected, "{text:?}");
        }
    }

    #[test]
    fn a_date_is_described_like_on_screen() {
        assert_eq!(describe_date(day(2026, 12, 24)), "Dec 24, 2026");
        assert_eq!(describe_date(day(1900, 1, 1)), "Jan 1, 1900");
    }
}
