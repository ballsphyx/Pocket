//! The loans that the user owes, as budgets see them: what they are called, and what is due when.

use chrono::NaiveDate;
use serde::Serialize;

use super::date_range::{BudgetPreset, DateRange, list_presets};
use super::model::BudgetCategory;
use crate::loans::model::{SavedLoan, find_budget_labels};

/// Every loan that the user owes, in the order in which they were added. Worked out once for all budgets,
/// because each of them asks what is due on its days.
#[derive(Debug, Default)]
pub struct OwedLoans(Vec<OwedLoan>);

#[derive(Debug)]
pub struct OwedLoan {
    pub id: i64,
    pub label: String,
    pub is_paid: bool,
    /// The due date and amount of every payment that is not made yet, in order. None without a schedule.
    unpaid: Vec<(NaiveDate, i64)>,
}

/// What has to be paid of a loan on the days of a range.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DueLoan {
    pub category: BudgetCategory,
    pub label: String,
    pub due_centavos: i64,
}

/// A range that the form offers, with what is due in it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfferedRange {
    #[serde(flatten)]
    pub preset: BudgetPreset,
    pub due_loans: Vec<DueLoan>,
}

impl OwedLoans {
    /// `saved` is in the order in which the loans were added.
    pub fn new(saved: &[SavedLoan]) -> Self {
        Self(
            saved
                .iter()
                .zip(find_budget_labels(saved))
                .filter_map(|(loan, label)| {
                    let unpaid = loan.find_unpaid().map(|unpaid| {
                        (0..)
                            .zip(unpaid.list_due_dates())
                            .map(|(index, day)| (day, unpaid.amounts.find(index)))
                            .collect()
                    });
                    Some(OwedLoan {
                        id: loan.id,
                        label: label?,
                        is_paid: loan.left_centavos() == 0,
                        unpaid: unpaid.unwrap_or_default(),
                    })
                })
                .collect(),
        )
    }

    pub fn find(&self, id: i64) -> Option<&OwedLoan> {
        self.0.iter().find(|loan| loan.id == id)
    }

    /// Every loan with an unpaid payment in the range, and what those add up to.
    pub fn list_due(&self, range: DateRange) -> Vec<DueLoan> {
        self.0
            .iter()
            .filter_map(|loan| {
                Some(DueLoan {
                    category: BudgetCategory::Loan(loan.id),
                    label: loan.label.clone(),
                    due_centavos: loan.find_due_centavos(range)?,
                })
            })
            .collect()
    }

    /// The presets that start `today`, in the order in which the form shows them.
    pub fn offer_presets(&self, today: NaiveDate) -> Vec<OfferedRange> {
        list_presets(today)
            .into_iter()
            .map(|preset| OfferedRange {
                preset,
                due_loans: self.list_due(preset.range),
            })
            .collect()
    }
}

impl OwedLoan {
    /// None when no payment is due in the range.
    fn find_due_centavos(&self, range: DateRange) -> Option<i64> {
        // Every budget asks every loan, so the days before the range are skipped at once
        let first = self
            .unpaid
            .partition_point(|(day, _)| *day < range.start_date);
        self.unpaid[first..]
            .iter()
            .take_while(|(day, _)| *day <= range.end_date)
            .map(|(_, centavos)| *centavos)
            .reduce(|sum, centavos| sum + centavos)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::dates::DATE_FORMAT;
    use crate::entries::model::LoanMovement;
    use crate::loans::model::{LoanKind, LoanTerms, MovementSum, Origin, PaymentPlan};
    use crate::loans::schedule::Interval;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, DATE_FORMAT).unwrap()
    }

    fn range(start: &str, end: &str) -> DateRange {
        DateRange {
            start_date: day(start),
            end_date: day(end),
        }
    }

    fn saved(id: i64, name: &str, kind: LoanKind, paid: &[i64]) -> SavedLoan {
        let movement = match kind {
            LoanKind::Lent { .. } => LoanMovement::Repayment,
            _ => LoanMovement::Payment,
        };
        SavedLoan {
            id,
            terms: LoanTerms {
                name: name.to_owned(),
                amount_centavos: 20_000,
                kind,
            },
            movements: paid
                .iter()
                .map(|&centavos| MovementSum {
                    movement,
                    account_id: 1,
                    count: 1,
                    centavos,
                })
                .collect(),
        }
    }

    fn installment(next_due_date: &str, payment_count: u32, interval: Interval) -> LoanKind {
        LoanKind::Installment {
            plan: PaymentPlan {
                payment_count,
                interval,
            },
            paid_before_count: 0,
            next_due_date: day(next_due_date),
        }
    }

    fn origin(date: &str) -> Origin {
        Origin {
            account_id: 1,
            date: day(date),
        }
    }

    fn list(loans: &[SavedLoan], start: &str, end: &str) -> Vec<(i64, i64)> {
        OwedLoans::new(loans)
            .list_due(range(start, end))
            .into_iter()
            .map(|due| match due.category {
                BudgetCategory::Loan(id) => (id, due.due_centavos),
                BudgetCategory::Expense(category) => panic!("{category:?} is not a loan"),
            })
            .collect()
    }

    /// Story 3, scenario 2, and the days around the first and last one
    #[test]
    fn every_payment_from_the_first_to_the_last_day_is_due() {
        let loans = [saved(
            1,
            "Home Credit",
            installment("2027-01-04", 10, Interval::Weekly),
            &[],
        )];

        assert_eq!(list(&loans, "2027-01-01", "2027-01-31"), [(1, 80_000)]);
        for (start, end, expected) in [
            ("2027-01-04", "2027-01-04", 20_000),
            ("2027-01-04", "2027-01-11", 40_000),
            ("2027-01-05", "2027-01-11", 20_000),
            ("2027-01-04", "2027-01-10", 20_000),
            // The last of them is on March 8
            ("2027-03-08", "2099-12-31", 20_000),
            ("1900-01-01", "9999-12-31", 200_000),
        ] {
            assert_eq!(list(&loans, start, end), [(1, expected)], "{start} {end}");
        }
        for (start, end) in [
            ("2027-01-05", "2027-01-10"),
            ("2026-01-01", "2027-01-03"),
            ("2027-03-09", "2099-12-31"),
        ] {
            assert_eq!(list(&loans, start, end), [], "{start} {end}");
        }
    }

    #[test]
    fn paid_payments_and_loans_without_due_dates_are_never_due() {
        let kind = installment("2027-01-15", 2, Interval::Monthly);
        let borrowed = |plan| LoanKind::Borrowed {
            origin: origin("2027-01-01"),
            plan,
        };
        let loans = [
            saved(1, "One paid", kind, &[20_000]),
            saved(2, "All paid", kind, &[20_000, 20_000]),
            saved(3, "Ana", borrowed(None), &[]),
            saved(
                4,
                "Ben",
                LoanKind::Lent {
                    origin: origin("2027-01-01"),
                },
                &[],
            ),
        ];

        assert_eq!(list(&loans, "2027-01-01", "2027-02-28"), [(1, 20_000)]);
        assert_eq!(list(&loans, "2027-01-01", "2027-01-31"), []);
        let owed = OwedLoans::new(&loans);
        assert_eq!(
            [1, 2, 3].map(|id| owed.find(id).map(|loan| loan.is_paid)),
            [Some(false), Some(true), Some(false)]
        );
        assert!(owed.find(4).is_none(), "lent loans are not owed");
    }

    #[test]
    fn the_last_payment_is_due_with_what_the_others_leave() {
        let loans = [saved(
            7,
            "Ana",
            LoanKind::Borrowed {
                origin: origin("2027-01-01"),
                plan: Some(PaymentPlan {
                    payment_count: 3,
                    interval: Interval::Monthly,
                }),
            },
            &[6_666],
        )];

        assert_eq!(list(&loans, "2027-03-01", "2027-03-31"), [(7, 6_666)]);
        assert_eq!(list(&loans, "2027-04-01", "2027-04-30"), [(7, 6_668)]);
        assert_eq!(list(&loans, "2027-01-01", "2027-04-01"), [(7, 13_334)]);
        assert_eq!(
            json!(OwedLoans::new(&loans).list_due(range("2027-04-01", "2027-04-30"))),
            json!([{ "category": "loan-7", "label": "Ana's debt", "dueCentavos": 6_668 }])
        );
    }

    #[test]
    fn each_preset_has_what_is_due_in_it_in_the_order_in_which_the_loans_were_added() {
        let loans = [
            saved(
                1,
                "Later",
                installment("2027-01-15", 1, Interval::Daily),
                &[],
            ),
            saved(
                2,
                "Now",
                installment("2026-12-24", 400, Interval::Daily),
                &[],
            ),
        ];

        let offered = OwedLoans::new(&loans).offer_presets(day("2026-12-24"));

        let due: Vec<Vec<i64>> = offered
            .iter()
            .map(|offer| offer.due_loans.iter().map(|due| due.due_centavos).collect())
            .collect();
        assert_eq!(
            due,
            [
                vec![7 * 20_000],
                vec![15 * 20_000],
                vec![20_000, 31 * 20_000],
                vec![20_000, 365 * 20_000],
            ]
        );
    }
}
