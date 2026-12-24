//! Every decision about dates: presets, how long a range is, where today is in it, and the range of a copy.

use chrono::{Datelike, Days, Months, NaiveDate};
use serde::{Serialize, Serializer};

/// How a date is stored and sent to the frontend.
pub const DATE_FORMAT: &str = "%Y-%m-%d";
/// The years that a budget can be in.
pub const EARLIEST_YEAR: i32 = 1900;
pub const LATEST_YEAR: i32 = 9999;

/// All days from the first to the last, both included. The last is never before the first.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DateRange {
    #[serde(serialize_with = "serialize_date")]
    pub start_date: NaiveDate,
    #[serde(serialize_with = "serialize_date")]
    pub end_date: NaiveDate,
}

pub fn serialize_date<S: Serializer>(date: &NaiveDate, serializer: S) -> Result<S::Ok, S::Error> {
    serializer.collect_str(&date.format(DATE_FORMAT))
}

/// Where a day is compared with a range.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum BudgetStatus {
    Current,
    Upcoming,
    Ended,
}

impl DateRange {
    pub fn count_days(&self) -> i64 {
        (self.end_date - self.start_date).num_days() + 1
    }

    pub fn includes(&self, day: NaiveDate) -> bool {
        self.start_date <= day && day <= self.end_date
    }

    pub fn find_status(&self, today: NaiveDate) -> BudgetStatus {
        if today < self.start_date {
            BudgetStatus::Upcoming
        } else if today > self.end_date {
            BudgetStatus::Ended
        } else {
            BudgetStatus::Current
        }
    }

    /// The days that are left, counting today, or none unless the range includes today.
    pub fn count_days_left(&self, today: NaiveDate) -> Option<i64> {
        self.includes(today)
            .then(|| (self.end_date - today).num_days() + 1)
    }

    /// The range for a copy: the next half of a calendar month, or the next month or year if this is exactly
    /// one from any day on, and otherwise as many days. None if it would end too late.
    pub fn find_next_range(&self) -> Option<Self> {
        let start_date = self.end_date.succ_opt()?;
        let is_same_kind =
            |key: &PresetKey| key.find_range_from(self.start_date).as_ref() == Some(self);
        let next = if find_half_month(self.start_date).as_ref() == Some(self) {
            find_half_month(start_date)?
        } else if let Some(key) = [PresetKey::Month, PresetKey::Year]
            .iter()
            .find(|key| is_same_kind(key))
        {
            key.find_range_from(start_date)?
        } else {
            Self {
                start_date,
                end_date: start_date.checked_add_signed(self.end_date - self.start_date)?,
            }
        };
        next.ends_in_time().then_some(next)
    }

    fn ends_in_time(&self) -> bool {
        self.end_date.year() <= LATEST_YEAR
    }
}

/// The 1st to the 15th, or the 16th to the last day of the month, whichever includes this day. None only for
/// days that no calendar has.
fn find_half_month(day: NaiveDate) -> Option<DateRange> {
    let first_of_month = day.with_day(1)?;
    let (start_date, end_date) = if day.day() <= 15 {
        (first_of_month, day.with_day(15)?)
    } else {
        let first_of_next = first_of_month.checked_add_months(Months::new(1))?;
        (day.with_day(16)?, first_of_next.pred_opt()?)
    };
    Some(DateRange {
        start_date,
        end_date,
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum PresetKey {
    Week,
    HalfMonth,
    Month,
    Year,
}

impl PresetKey {
    /// The whole week, 15 days, month, or year that starts on this day. A month or year ends on the day before
    /// the same day of the next one, or before its last day if it does not have that day. None only for days
    /// that no calendar has.
    fn find_range_from(self, start_date: NaiveDate) -> Option<DateRange> {
        let day_after = match self {
            Self::Week => start_date.checked_add_days(Days::new(7)),
            Self::HalfMonth => start_date.checked_add_days(Days::new(15)),
            Self::Month => start_date.checked_add_months(Months::new(1)),
            Self::Year => start_date.checked_add_months(Months::new(12)),
        }?;
        Some(DateRange {
            start_date,
            end_date: day_after.pred_opt()?,
        })
    }
}

/// A range that the form offers.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct BudgetPreset {
    pub key: PresetKey,
    #[serde(flatten)]
    pub range: DateRange,
}

/// The presets that start `today`, in the order in which the form shows them. Those that would end too late are
/// left out.
pub fn list_presets(today: NaiveDate) -> Vec<BudgetPreset> {
    [
        PresetKey::Week,
        PresetKey::HalfMonth,
        PresetKey::Month,
        PresetKey::Year,
    ]
    .into_iter()
    .filter_map(|key| {
        key.find_range_from(today)
            .filter(DateRange::ends_in_time)
            .map(|range| BudgetPreset { key, range })
    })
    .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, DATE_FORMAT).unwrap()
    }

    fn range(start: &str, end: &str) -> DateRange {
        DateRange {
            start_date: day(start),
            end_date: day(end),
        }
    }

    fn assert_presets(today: &str, expected: [(&str, &str); 4]) {
        let keys = [
            PresetKey::Week,
            PresetKey::HalfMonth,
            PresetKey::Month,
            PresetKey::Year,
        ];
        let expected: Vec<BudgetPreset> = keys
            .into_iter()
            .zip(expected)
            .map(|(key, (start, end))| BudgetPreset {
                key,
                range: range(start, end),
            })
            .collect();
        assert_eq!(list_presets(day(today)), expected, "on {today}");
    }

    #[test]
    fn presets_have_their_full_length_from_today() {
        assert_presets(
            "2026-12-24",
            [
                ("2026-12-24", "2026-12-30"),
                ("2026-12-24", "2027-01-07"),
                ("2026-12-24", "2027-01-23"),
                ("2026-12-24", "2027-12-23"),
            ],
        );
        // The first of a month, where they are the calendar month and year
        assert_presets(
            "2027-01-01",
            [
                ("2027-01-01", "2027-01-07"),
                ("2027-01-01", "2027-01-15"),
                ("2027-01-01", "2027-01-31"),
                ("2027-01-01", "2027-12-31"),
            ],
        );
        // The next month does not have this day
        assert_presets(
            "2027-01-31",
            [
                ("2027-01-31", "2027-02-06"),
                ("2027-01-31", "2027-02-14"),
                ("2027-01-31", "2027-02-27"),
                ("2027-01-31", "2028-01-30"),
            ],
        );
        // The next year does not have this day
        assert_presets(
            "2028-02-29",
            [
                ("2028-02-29", "2028-03-06"),
                ("2028-02-29", "2028-03-14"),
                ("2028-02-29", "2028-03-28"),
                ("2028-02-29", "2029-02-27"),
            ],
        );
    }

    /// SC-004
    #[test]
    fn presets_and_their_copies_are_right_for_every_day_of_five_years() {
        let mut today = day("2024-01-01");
        while today <= day("2028-12-31") {
            let presets = list_presets(today);
            assert_eq!(presets.len(), 4);
            for BudgetPreset { key, range } in presets {
                let context = format!("{key:?} on {today}");
                assert_eq!(range.start_date, today, "{context}");

                let counted = range
                    .start_date
                    .iter_days()
                    .take_while(|date| *date <= range.end_date)
                    .count();
                assert_eq!(range.count_days(), counted as i64, "{context}");
                let day_after = range.end_date.succ_opt().unwrap();
                let is_last_of_month = day_after.succ_opt().unwrap().day() == 1;
                let is_same_day_or_last = day_after.day() == today.day()
                    || (day_after.day() < today.day() && is_last_of_month);
                match key {
                    PresetKey::Week => assert_eq!(counted, 7, "{context}"),
                    PresetKey::HalfMonth => assert_eq!(counted, 15, "{context}"),
                    PresetKey::Month => {
                        assert_eq!(day_after.month0(), today.month() % 12, "{context}");
                        assert!(is_same_day_or_last, "{context}");
                    }
                    PresetKey::Year => {
                        assert_eq!(day_after.year(), today.year() + 1, "{context}");
                        assert_eq!(day_after.month(), today.month(), "{context}");
                        assert!(is_same_day_or_last, "{context}");
                    }
                }

                let next = range.find_next_range().unwrap();
                assert_eq!(next.start_date, day_after, "copy of {context}");
                if key == PresetKey::HalfMonth && today.day() == 1 {
                    // Also the first half of the calendar month, so the copy is the second
                    assert_eq!(next.end_date.month(), today.month(), "copy of {context}");
                    assert_eq!(next.end_date.succ_opt().unwrap().day(), 1, "{context}");
                } else {
                    let same_preset_then = list_presets(day_after)
                        .into_iter()
                        .find(|preset| preset.key == key)
                        .unwrap();
                    assert_eq!(next, same_preset_then.range, "copy of {context}");
                }
            }
            today = today.succ_opt().unwrap();
        }
    }

    #[test]
    fn presets_that_would_end_too_late_are_left_out() {
        let list_keys = |today: &str| -> Vec<PresetKey> {
            list_presets(day(today))
                .into_iter()
                .map(|preset| preset.key)
                .collect()
        };
        assert_eq!(list_keys("9999-01-01").len(), 4);
        assert_eq!(
            list_keys("9999-12-01"),
            [PresetKey::Week, PresetKey::HalfMonth, PresetKey::Month]
        );
        assert_eq!(list_keys("9999-12-31"), []);
    }

    #[test]
    fn both_the_first_and_the_last_day_are_counted() {
        for (start, end, expected) in [
            ("2026-12-24", "2026-12-24", 1),
            ("2026-12-24", "2027-01-05", 13),
            ("2026-12-01", "2026-12-31", 31),
            ("1900-01-01", "9999-12-31", 2_958_464),
        ] {
            assert_eq!(range(start, end).count_days(), expected);
        }
    }

    #[test]
    fn a_range_is_current_from_its_first_to_its_last_day() {
        let budget = range("2026-12-10", "2026-12-20");
        for (today, status, days_left) in [
            ("2026-12-09", BudgetStatus::Upcoming, None),
            ("2026-12-10", BudgetStatus::Current, Some(11)),
            ("2026-12-19", BudgetStatus::Current, Some(2)),
            ("2026-12-20", BudgetStatus::Current, Some(1)),
            ("2026-12-21", BudgetStatus::Ended, None),
        ] {
            assert_eq!(budget.find_status(day(today)), status, "on {today}");
            assert_eq!(budget.count_days_left(day(today)), days_left, "on {today}");
        }
    }

    #[test]
    fn a_copy_is_the_next_period_or_as_many_days() {
        for (original, copy) in [
            // Exactly a half-month, month, and year
            (("2027-02-16", "2027-02-28"), ("2027-03-01", "2027-03-15")),
            (("2026-12-01", "2026-12-31"), ("2027-01-01", "2027-01-31")),
            (("2027-01-01", "2027-12-31"), ("2028-01-01", "2028-12-31")),
            // A month and a year that start on another day, also without that day in the next one
            (("2026-12-24", "2027-01-23"), ("2027-01-24", "2027-02-23")),
            (("2026-12-24", "2027-12-23"), ("2027-12-24", "2028-12-23")),
            (("2027-01-31", "2027-02-27"), ("2027-02-28", "2027-03-27")),
            // 10 days, one day, and a part of a month
            (("2026-12-17", "2026-12-26"), ("2026-12-27", "2027-01-05")),
            (("2026-12-31", "2026-12-31"), ("2027-01-01", "2027-01-01")),
            (("2026-12-02", "2026-12-31"), ("2027-01-01", "2027-01-30")),
            (("2027-02-16", "2027-02-27"), ("2027-02-28", "2027-03-11")),
            // The last one that is possible
            (("9998-01-01", "9998-12-31"), ("9999-01-01", "9999-12-31")),
        ] {
            assert_eq!(
                range(original.0, original.1).find_next_range(),
                Some(range(copy.0, copy.1)),
                "copy of {original:?}"
            );
        }
    }

    #[test]
    fn a_copy_that_would_end_too_late_has_no_dates() {
        for (start, end) in [
            ("9999-12-31", "9999-12-31"),
            ("9999-12-01", "9999-12-31"),
            ("9999-12-20", "9999-12-26"),
            ("1900-01-01", "9999-12-31"),
        ] {
            assert_eq!(range(start, end).find_next_range(), None, "{start} {end}");
        }
    }

    #[test]
    fn no_date_makes_it_fail() {
        for today in [
            day("1900-01-01"),
            day("9999-12-31"),
            NaiveDate::MAX.checked_sub_days(Days::new(1)).unwrap(),
            NaiveDate::MAX,
            NaiveDate::MIN,
        ] {
            for preset in list_presets(today) {
                preset.range.find_next_range();
            }
        }
    }
}
