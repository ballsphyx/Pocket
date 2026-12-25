//! When the payments of a loan are due, and how much each of them is.

use chrono::{Days, Months, NaiveDate};
use serde::{Deserialize, Serialize};

use crate::dates::is_in_time;

/// How much time there is between two payments.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Interval {
    Daily,
    Weekly,
    Monthly,
    Yearly,
}

impl Interval {
    /// The stored value, which must never change once loans use it.
    pub fn key(self) -> &'static str {
        match self {
            Self::Daily => "daily",
            Self::Weekly => "weekly",
            Self::Monthly => "monthly",
            Self::Yearly => "yearly",
        }
    }

    pub fn from_key(key: &str) -> Option<Self> {
        [Self::Daily, Self::Weekly, Self::Monthly, Self::Yearly]
            .into_iter()
            .find(|interval| interval.key() == key)
    }

    /// The day that is this many intervals later. In a month without that day, it is the last one. None after
    /// the last day that the app can show.
    fn count_from(self, day: NaiveDate, steps: u32) -> Option<NaiveDate> {
        match self {
            Self::Daily => day.checked_add_days(Days::new(steps.into())),
            Self::Weekly => day.checked_add_days(Days::new(u64::from(steps) * 7)),
            Self::Monthly => day.checked_add_months(Months::new(steps)),
            Self::Yearly => day.checked_add_months(Months::new(steps.checked_mul(12)?)),
        }
        .filter(|date| is_in_time(*date))
    }
}

/// Every due date of a loan, except for payments that were made before it was added.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Schedule {
    /// Each due date is counted from this day. Counting from the one before it would keep a day that a short
    /// month has moved.
    pub counted_from: NaiveDate,
    /// How many intervals after that day the first payment is due.
    pub first_step: u32,
    pub interval: Interval,
    /// At least one.
    pub due_count: u32,
}

impl Schedule {
    /// The due dates in order, from the one with this index on. They end before one that
    /// the app cannot show.
    pub fn list_due_dates(&self, first_index: u32) -> impl Iterator<Item = NaiveDate> + use<> {
        let Self {
            counted_from,
            first_step,
            interval,
            due_count,
        } = *self;
        (first_index..due_count).map_while(move |index| {
            interval.count_from(counted_from, first_step.checked_add(index)?)
        })
    }

    /// Whether the app can show every due date.
    pub fn ends_in_time(&self) -> bool {
        self.due_count
            .checked_sub(1)
            .is_some_and(|last_index| self.list_due_dates(last_index).next().is_some())
    }
}

/// How what is left of a loan is spread over the payments that are not made yet.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UnpaidAmounts {
    /// At least one.
    pub count: u32,
    pub regular_centavos: i64,
    /// The last one has everything that the others leave, so that they always add up.
    pub last_centavos: i64,
}

impl UnpaidAmounts {
    /// None when no payment is left.
    pub fn divide(left_centavos: i64, regular_centavos: i64, count: u32) -> Option<Self> {
        let regular_count = i64::from(count.checked_sub(1)?);
        Some(Self {
            count,
            regular_centavos,
            last_centavos: left_centavos - regular_centavos * regular_count,
        })
    }

    /// The amount of the unpaid payment with this index, from 0.
    pub fn find(&self, index: u32) -> i64 {
        if index + 1 == self.count {
            self.last_centavos
        } else {
            self.regular_centavos
        }
    }
}

#[cfg(test)]
mod tests {
    use chrono::Datelike;

    use super::*;
    use crate::dates::DATE_FORMAT;

    const INTERVALS: [Interval; 4] = [
        Interval::Daily,
        Interval::Weekly,
        Interval::Monthly,
        Interval::Yearly,
    ];

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, DATE_FORMAT).unwrap()
    }

    fn schedule(counted_from: &str, first_step: u32, interval: Interval, count: u32) -> Schedule {
        Schedule {
            counted_from: day(counted_from),
            first_step,
            interval,
            due_count: count,
        }
    }

    fn list(schedule: Schedule) -> Vec<String> {
        schedule
            .list_due_dates(0)
            .map(|date| date.to_string())
            .collect()
    }

    #[test]
    fn interval_keys_match_the_stored_and_sent_values() {
        for (interval, key) in INTERVALS
            .into_iter()
            .zip(["daily", "weekly", "monthly", "yearly"])
        {
            assert_eq!(interval.key(), key);
            assert_eq!(Interval::from_key(key), Some(interval));
            assert_eq!(serde_json::json!(interval), key);
        }
        assert_eq!(Interval::from_key("Monthly"), None);
    }

    #[test]
    fn a_month_without_the_day_uses_its_last_one_and_the_next_has_the_day_again() {
        assert_eq!(
            list(schedule("2027-01-31", 0, Interval::Monthly, 4)),
            ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]
        );
        assert_eq!(
            list(schedule("2028-02-29", 0, Interval::Yearly, 5)),
            [
                "2028-02-29",
                "2029-02-28",
                "2030-02-28",
                "2031-02-28",
                "2032-02-29"
            ]
        );
    }

    #[test]
    fn a_borrowed_loan_is_first_due_an_interval_after_its_date() {
        for (interval, first, second) in [
            (Interval::Daily, "2027-02-01", "2027-02-02"),
            (Interval::Weekly, "2027-02-07", "2027-02-14"),
            // The first one is already shortened, and the second is not counted from it
            (Interval::Monthly, "2027-02-28", "2027-03-31"),
            (Interval::Yearly, "2028-01-31", "2029-01-31"),
        ] {
            assert_eq!(
                list(schedule("2027-01-31", 1, interval, 2)),
                [first, second]
            );
        }
    }

    #[test]
    fn due_dates_can_start_at_a_later_one() {
        let monthly = schedule("2027-01-31", 0, Interval::Monthly, 4);
        let dates: Vec<NaiveDate> = monthly.list_due_dates(2).collect();
        assert_eq!(dates, [day("2027-03-31"), day("2027-04-30")]);
        assert_eq!(monthly.list_due_dates(4).count(), 0);
        assert_eq!(monthly.list_due_dates(u32::MAX).count(), 0);
    }

    /// SC-004
    #[test]
    fn due_dates_are_right_for_every_start_day_of_five_years() {
        const COUNT: u32 = 61;
        let mut start = day("2024-01-01");
        while start <= day("2028-12-31") {
            for interval in INTERVALS {
                let dates: Vec<NaiveDate> = schedule(&start.to_string(), 0, interval, COUNT)
                    .list_due_dates(0)
                    .collect();
                assert_eq!(dates.len(), COUNT as usize);
                assert_eq!(dates[0], start);
                assert!(
                    dates.is_sorted_by(|first, second| first < second),
                    "{start}"
                );
                for (step, date) in (0_i32..).zip(&dates) {
                    let context = format!("{interval:?} from {start}, step {step}");
                    let months = |date: &NaiveDate| date.year() * 12 + date.month0() as i32;
                    let step_months = match interval {
                        Interval::Daily | Interval::Weekly => {
                            let days = if interval == Interval::Daily { 1 } else { 7 };
                            let expected = i64::from(step) * days;
                            assert_eq!((*date - start).num_days(), expected, "{context}");
                            continue;
                        }
                        Interval::Monthly => 1,
                        Interval::Yearly => 12,
                    };
                    assert_eq!(
                        months(date) - months(&start),
                        step * step_months,
                        "{context}"
                    );
                    let is_last_of_month = date.succ_opt().unwrap().day() == 1;
                    assert!(
                        date.day() == start.day() || (date.day() < start.day() && is_last_of_month),
                        "{context}"
                    );
                }
            }
            start = start.succ_opt().unwrap();
        }
    }

    #[test]
    fn there_are_no_due_dates_after_the_last_day_that_can_be_shown() {
        for (start, interval, count, is_in_time) in [
            ("9999-12-31", Interval::Daily, 1, true),
            ("9999-12-31", Interval::Daily, 2, false),
            ("9999-12-01", Interval::Weekly, 5, true),
            ("9999-12-01", Interval::Weekly, 6, false),
            ("9999-01-31", Interval::Monthly, 12, true),
            ("9999-01-31", Interval::Monthly, 13, false),
            ("9990-06-01", Interval::Yearly, 10, true),
            ("9990-06-01", Interval::Yearly, 11, false),
        ] {
            let schedule = schedule(start, 0, interval, count);
            assert_eq!(schedule.ends_in_time(), is_in_time, "{schedule:?}");
            let listed = schedule.list_due_dates(0).count();
            assert_eq!(listed as u32, if is_in_time { count } else { count - 1 });
        }
    }

    #[test]
    fn no_date_or_number_makes_it_fail() {
        for counted_from in [NaiveDate::MIN, day("1900-01-01"), NaiveDate::MAX] {
            for interval in INTERVALS {
                for (first_step, due_count) in [(0, 1), (1, 3_650), (u32::MAX, u32::MAX)] {
                    let schedule = Schedule {
                        counted_from,
                        first_step,
                        interval,
                        due_count,
                    };
                    schedule.ends_in_time();
                    schedule.list_due_dates(0).take(5_000).count();
                    schedule.list_due_dates(u32::MAX - 1).take(5).count();
                }
            }
        }
    }

    /// The amounts of what is not paid yet of ₱1,000.00 in 3 payments.
    fn list_unpaid(paid: &[i64]) -> Vec<i64> {
        let unpaid_count = 3 - paid.len() as u32;
        let left = 100_000 - paid.iter().sum::<i64>();
        UnpaidAmounts::divide(left, 33_333, unpaid_count).map_or_else(Vec::new, |amounts| {
            (0..unpaid_count).map(|index| amounts.find(index)).collect()
        })
    }

    #[test]
    fn the_last_payment_has_what_the_others_leave() {
        assert_eq!(list_unpaid(&[]), [33_333, 33_333, 33_334]);
        assert_eq!(list_unpaid(&[33_333]), [33_333, 33_334]);
        assert_eq!(list_unpaid(&[33_333, 33_333]), [33_334]);
        assert!(list_unpaid(&[33_333, 33_333, 33_334]).is_empty());
    }

    /// The edge case of the spec.
    #[test]
    fn what_is_due_after_deleting_a_payment_is_still_everything_that_is_left() {
        // The first or second of three was deleted, so the one with the extra centavo remains
        assert_eq!(list_unpaid(&[33_333, 33_334]), [33_333]);
        assert_eq!(list_unpaid(&[33_334]), [33_333, 33_333]);
        // The last one was deleted
        assert_eq!(list_unpaid(&[33_333, 33_333]), [33_334]);
    }

    #[test]
    fn amounts_add_up_after_any_series_of_payments_and_deletions() {
        // A small generator (xorshift64), so that a failing run can be repeated
        let mut state: u64 = 6;
        let mut below = |limit: u64| {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            state % limit
        };
        for _ in 0..20_000 {
            let count = below(40) + 1;
            let total = (count + below(1_000_000)) as i64;
            let regular = total / count as i64;
            let mut paid: Vec<i64> = Vec::new();
            for _ in 0..30 {
                let left = total - paid.iter().sum::<i64>();
                let unpaid_count = count as u32 - paid.len() as u32;
                let amounts = UnpaidAmounts::divide(left, regular, unpaid_count);
                let unpaid: Vec<i64> = (0..unpaid_count)
                    .filter_map(|index| amounts.map(|amounts| amounts.find(index)))
                    .collect();
                assert_eq!(unpaid.iter().sum::<i64>(), left);
                assert!(unpaid.iter().chain(&paid).all(|centavos| *centavos >= 1));
                assert_eq!(left == 0, unpaid_count == 0);

                match unpaid.first() {
                    Some(next) if paid.is_empty() || below(3) > 0 => paid.push(*next),
                    _ => {
                        paid.remove(below(paid.len() as u64) as usize);
                    }
                }
            }
        }
    }
}
