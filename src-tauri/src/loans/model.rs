//! A loan, what is paid and left of it, and the order in which loans are listed.

use std::cmp::Reverse;
use std::collections::{BTreeMap, HashMap};

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use super::schedule::{Interval, Schedule, UnpaidAmounts};
use crate::dates::{describe_date, serialize_date, serialize_optional_date};
use crate::entries::model::{CategoryOption, Entry, EntryKind, LoanMovement};
use crate::pesos::format_pesos;

/// Everything about a loan that users decide, already checked against every rule.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LoanTerms {
    /// The store, lender, or person.
    pub name: String,
    /// The bill of an installment loan, or the whole amount of a personal loan.
    pub amount_centavos: i64,
    pub kind: LoanKind,
}

/// The kind of a loan, with what only that kind has.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LoanKind {
    Installment {
        plan: PaymentPlan,
        /// Less than the number of payments.
        paid_before_count: u32,
        next_due_date: NaiveDate,
    },
    Borrowed {
        origin: Origin,
        plan: Option<PaymentPlan>,
    },
    Lent {
        origin: Origin,
    },
}

/// How many payments there are, and how much time is between them.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PaymentPlan {
    /// At least one.
    pub payment_count: u32,
    pub interval: Interval,
}

/// Where and when the money of a personal loan came or went.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Origin {
    pub account_id: i64,
    pub date: NaiveDate,
}

/// A loan with what its entries add up to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SavedLoan {
    pub id: i64,
    pub terms: LoanTerms,
    /// By account, in the order in which those were added.
    pub movements: Vec<MovementSum>,
}

/// What the entries of a loan with the same type and account add up to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MovementSum {
    pub movement: LoanMovement,
    pub account_id: i64,
    pub count: u32,
    pub centavos: i64,
}

/// The payments of a loan with a schedule that are not made yet.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UnpaidPayments {
    pub schedule: Schedule,
    /// Where the first of them is in the schedule, from 0.
    pub first_index: u32,
    pub amounts: UnpaidAmounts,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum LoanStatus {
    Open,
    /// The earliest payment that is not made was due before today.
    Overdue,
    Paid,
}

/// A saved loan, with everything that follows from its entries.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Loan {
    pub id: i64,
    pub kind: &'static str,
    pub name: String,
    pub amount_centavos: i64,
    pub account_id: Option<i64>,
    #[serde(serialize_with = "serialize_optional_date")]
    pub date: Option<NaiveDate>,
    /// Whether borrowing or lending it did.
    pub changed_balance: bool,
    pub payment_count: Option<u32>,
    /// Includes those that were made before the loan was added.
    pub paid_count: Option<u32>,
    pub paid_before_count: u32,
    pub interval: Option<Interval>,
    pub total_centavos: i64,
    pub paid_centavos: i64,
    pub left_centavos: i64,
    pub status: LoanStatus,
    /// The earliest one that is not paid.
    #[serde(serialize_with = "serialize_optional_date")]
    pub next_due_date: Option<NaiveDate>,
    pub next_payment_centavos: Option<i64>,
    /// Whether any were recorded.
    pub has_payments: bool,
    /// None for a loan that others owe to the user.
    pub budget_category: Option<CategoryOption>,
    /// What deleting it does to balances, without accounts that stay the same.
    pub undone_changes: Vec<BalanceChange>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BalanceChange {
    pub account_id: i64,
    pub centavos: i64,
}

/// The values of the loan form, as the user entered them. Those that the kind does not have are ignored.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoanInput {
    pub kind: LoanType,
    pub name: String,
    /// The bill of an installment loan, or the whole amount of a personal loan.
    pub amount: String,
    pub account_id: Option<i64>,
    pub date: String,
    /// Only for a borrowed loan. An installment loan always is.
    pub is_scheduled: bool,
    pub payment_count: String,
    pub interval: Interval,
    pub paid_before_count: String,
    pub next_due_date: String,
    /// The day on which the form was opened, which is what the user saw as today.
    pub opened_on: String,
}

/// A kind of loan without its values.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LoanType {
    Installment,
    Borrowed,
    Lent,
}

/// What the form shows about its values while they are typed. None is what cannot be calculated yet.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoanPreview {
    pub total_centavos: Option<i64>,
    /// None without a schedule.
    pub payment_centavos: Option<i64>,
    /// Only when it differs.
    pub last_payment_centavos: Option<i64>,
}

/// The values of the payment form, as the user entered them.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PaymentInput {
    /// Ignored for a loan with scheduled payments.
    pub amount: String,
    pub account_id: Option<i64>,
    pub date: String,
    /// What was left when the form was opened, so that no payment is recorded twice.
    pub shown_left_centavos: i64,
}

/// One loan with everything there is to know about it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoanDetails {
    pub loan: Loan,
    /// In order, without payments that were made before the loan was added.
    pub due_dates: Vec<LoanDueDate>,
    /// Every movement of money, latest first.
    pub history: Vec<Entry>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoanDueDate {
    /// Its place among all payments, from 1.
    pub number: u32,
    #[serde(serialize_with = "serialize_date")]
    pub date: NaiveDate,
    pub amount_centavos: i64,
    pub status: DueDateStatus,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum DueDateStatus {
    Paid,
    /// It was before today.
    Overdue,
    Unpaid,
}

impl LoanKind {
    /// The stored and sent value, which must never change once loans use it.
    pub fn key(self) -> &'static str {
        match self {
            Self::Installment { .. } => "installment",
            Self::Borrowed { .. } => "borrowed",
            Self::Lent { .. } => "lent",
        }
    }

    pub fn without_values(self) -> LoanType {
        match self {
            Self::Installment { .. } => LoanType::Installment,
            Self::Borrowed { .. } => LoanType::Borrowed,
            Self::Lent { .. } => LoanType::Lent,
        }
    }

    /// How the money of a personal loan first moves. None for an installment loan.
    pub fn first_movement(self) -> Option<LoanMovement> {
        match self {
            Self::Installment { .. } => None,
            Self::Borrowed { .. } => Some(LoanMovement::Borrowing),
            Self::Lent { .. } => Some(LoanMovement::Lending),
        }
    }

    /// None for an installment loan, which starts without any money.
    pub fn origin(self) -> Option<Origin> {
        match self {
            Self::Installment { .. } => None,
            Self::Borrowed { origin, .. } | Self::Lent { origin } => Some(origin),
        }
    }

    /// None without scheduled payments.
    pub fn plan(self) -> Option<PaymentPlan> {
        match self {
            Self::Installment { plan, .. } => Some(plan),
            Self::Borrowed { plan, .. } => plan,
            Self::Lent { .. } => None,
        }
    }

    pub fn paid_before_count(self) -> u32 {
        match self {
            Self::Installment {
                paid_before_count, ..
            } => paid_before_count,
            Self::Borrowed { .. } | Self::Lent { .. } => 0,
        }
    }

    /// When the payments are due that were not made before the loan was added. None without scheduled ones.
    pub fn schedule(self) -> Option<Schedule> {
        let PaymentPlan {
            payment_count,
            interval,
        } = self.plan()?;
        let (counted_from, first_step) = match self {
            Self::Installment { next_due_date, .. } => (next_due_date, 0),
            Self::Borrowed { origin, .. } | Self::Lent { origin } => (origin.date, 1),
        };
        Some(Schedule {
            counted_from,
            first_step,
            interval,
            due_count: payment_count.saturating_sub(self.paid_before_count()),
        })
    }
}

impl LoanTerms {
    pub fn total_centavos(&self) -> i64 {
        match self.kind {
            LoanKind::Installment { plan, .. } => {
                self.amount_centavos * i64::from(plan.payment_count)
            }
            LoanKind::Borrowed { .. } | LoanKind::Lent { .. } => self.amount_centavos,
        }
    }

    /// The amount of every scheduled payment but the last, which has the rest. None without scheduled ones.
    pub fn regular_payment_centavos(&self) -> Option<i64> {
        match self.kind {
            LoanKind::Installment { .. } => Some(self.amount_centavos),
            LoanKind::Borrowed { .. } | LoanKind::Lent { .. } => self
                .kind
                .plan()
                .and_then(|plan| self.amount_centavos.checked_div(plan.payment_count.into())),
        }
    }

    /// What a budget calls it, or none for a loan that others owe to the user.
    fn budget_label(&self) -> Option<String> {
        match self.kind {
            LoanKind::Installment { .. } => Some(self.name.clone()),
            LoanKind::Borrowed { .. } => Some(format!("{}'s debt", self.name)),
            LoanKind::Lent { .. } => None,
        }
    }

    /// What tells it apart from others with the same label.
    fn describe_apart(&self) -> String {
        let total = format_pesos(self.total_centavos());
        match self.kind.origin() {
            Some(Origin { date, .. }) => format!("{total}, {}", describe_date(date)),
            None => total,
        }
    }
}

impl SavedLoan {
    fn payments(&self) -> impl Iterator<Item = &MovementSum> {
        self.movements
            .iter()
            .filter(|sum| sum.movement.is_payment())
    }

    /// How many payments were recorded.
    pub fn count_payments(&self) -> u32 {
        self.payments().map(|sum| sum.count).sum()
    }

    /// With the payments that were made before the loan was added.
    pub fn paid_centavos(&self) -> i64 {
        let paid_before =
            self.terms.amount_centavos * i64::from(self.terms.kind.paid_before_count());
        paid_before + self.payments().map(|sum| sum.centavos).sum::<i64>()
    }

    pub fn left_centavos(&self) -> i64 {
        self.terms.total_centavos() - self.paid_centavos()
    }

    /// Whether borrowing or lending it changed the balance of its account.
    pub fn changed_balance(&self) -> bool {
        self.movements.iter().any(|sum| !sum.movement.is_payment())
    }

    /// Whether it is a personal loan from this day.
    pub fn is_from(&self, date: NaiveDate) -> bool {
        self.terms
            .kind
            .origin()
            .is_some_and(|origin| origin.date == date)
    }

    /// The centavos that all its entries together added to the balance of an account, or took from it when
    /// negative.
    pub fn find_change(&self, account_id: i64) -> i64 {
        self.movements
            .iter()
            .filter(|sum| sum.account_id == account_id)
            .map(|sum| sum.movement.change_by(sum.centavos))
            .sum()
    }

    /// None without a schedule, and when everything is paid.
    pub fn find_unpaid(&self) -> Option<UnpaidPayments> {
        let schedule = self.terms.kind.schedule()?;
        let first_index = self.count_payments();
        let amounts = UnpaidAmounts::divide(
            self.left_centavos(),
            self.terms.regular_payment_centavos()?,
            schedule.due_count.saturating_sub(first_index),
        )?;
        Some(UnpaidPayments {
            schedule,
            first_index,
            amounts,
        })
    }

    /// What deleting it does to each balance, in the order of the accounts.
    fn list_undone_changes(&self) -> Vec<BalanceChange> {
        let mut by_account: BTreeMap<i64, i64> = BTreeMap::new();
        for sum in &self.movements {
            *by_account.entry(sum.account_id).or_default() -= sum.movement.change_by(sum.centavos);
        }
        by_account
            .into_iter()
            .filter(|(_, centavos)| *centavos != 0)
            .map(|(account_id, centavos)| BalanceChange {
                account_id,
                centavos,
            })
            .collect()
    }

    fn describe(&self, budget_label: Option<String>, today: NaiveDate) -> Loan {
        let LoanTerms {
            name,
            amount_centavos,
            kind,
        } = &self.terms;
        let left_centavos = self.left_centavos();
        let unpaid = self.find_unpaid();
        let next_due_date = unpaid.and_then(|unpaid| unpaid.list_due_dates().next());
        let plan = kind.plan();
        Loan {
            id: self.id,
            kind: kind.key(),
            name: name.clone(),
            amount_centavos: *amount_centavos,
            account_id: kind.origin().map(|origin| origin.account_id),
            date: kind.origin().map(|origin| origin.date),
            changed_balance: self.changed_balance(),
            payment_count: plan.map(|plan| plan.payment_count),
            paid_count: plan.map(|_| kind.paid_before_count() + self.count_payments()),
            paid_before_count: kind.paid_before_count(),
            interval: plan.map(|plan| plan.interval),
            total_centavos: self.terms.total_centavos(),
            paid_centavos: self.paid_centavos(),
            left_centavos,
            status: if left_centavos == 0 {
                LoanStatus::Paid
            } else if next_due_date.is_some_and(|date| date < today) {
                LoanStatus::Overdue
            } else {
                LoanStatus::Open
            },
            next_due_date,
            next_payment_centavos: unpaid.map(|unpaid| unpaid.amounts.find(0)),
            has_payments: self.count_payments() > 0,
            budget_category: budget_label.map(|label| CategoryOption {
                key: write_loan_key(self.id),
                label,
            }),
            undone_changes: self.list_undone_changes(),
        }
    }
}

impl LoanDetails {
    /// `history` has every entry of the loan, latest first.
    pub fn new(saved: &SavedLoan, loan: Loan, history: Vec<Entry>, today: NaiveDate) -> Self {
        Self {
            due_dates: list_due_dates(saved, &history, today),
            loan,
            history,
        }
    }
}

/// Every payment covers the earliest due date that was unpaid when it was recorded, whatever its own date is.
/// Empty without scheduled payments.
fn list_due_dates(saved: &SavedLoan, history: &[Entry], today: NaiveDate) -> Vec<LoanDueDate> {
    let Some(schedule) = saved.terms.kind.schedule() else {
        return Vec::new();
    };
    // IDs are in the order in which entries were added
    let payments: BTreeMap<i64, i64> = history
        .iter()
        .filter(|entry| {
            matches!(entry.details.kind, EntryKind::Loan { movement, .. } if movement.is_payment())
        })
        .map(|entry| (entry.id, entry.details.amount_centavos))
        .collect();
    let paid = payments
        .into_values()
        .map(|centavos| (centavos, DueDateStatus::Paid));
    let unpaid = saved.find_unpaid().into_iter().flat_map(|unpaid| {
        (0..unpaid.amounts.count)
            .map(move |index| (unpaid.amounts.find(index), DueDateStatus::Unpaid))
    });

    (saved.terms.kind.paid_before_count() + 1..)
        .zip(schedule.list_due_dates(0))
        .zip(paid.chain(unpaid))
        .map(|((number, date), (amount_centavos, status))| LoanDueDate {
            number,
            date,
            amount_centavos,
            status: if status == DueDateStatus::Unpaid && date < today {
                DueDateStatus::Overdue
            } else {
                status
            },
        })
        .collect()
}

impl UnpaidPayments {
    /// From the earliest one on.
    pub fn list_due_dates(&self) -> impl Iterator<Item = NaiveDate> + use<> {
        self.schedule.list_due_dates(self.first_index)
    }
}

/// How a loan is named among the categories of a budget.
pub fn write_loan_key(id: i64) -> String {
    format!("loan-{id}")
}

/// The ID in such a name, or none for any other text.
pub fn read_loan_key(key: &str) -> Option<i64> {
    let id = key.strip_prefix("loan-")?.parse().ok()?;
    (write_loan_key(id) == key).then_some(id)
}

/// Every loan as it is on the day `today`, in the order in which they are listed. `saved` is in the order in
/// which they were added.
pub fn list_loans(saved: &[SavedLoan], today: NaiveDate) -> Vec<Loan> {
    let mut loans: Vec<Loan> = saved
        .iter()
        .zip(find_budget_labels(saved))
        .map(|(loan, label)| loan.describe(label, today))
        .collect();
    loans.sort_by_key(|loan| {
        let group = match (loan.status, loan.next_due_date) {
            (LoanStatus::Paid, _) => 2,
            (_, None) => 1,
            _ => 0,
        };
        (group, loan.next_due_date, Reverse(loan.id))
    });
    loans
}

/// What a budget calls each loan, or none for those that others owe to the user. Loans with the same label also
/// get their total and date, and a number if that is not enough.
pub fn find_budget_labels(saved: &[SavedLoan]) -> Vec<Option<String>> {
    let labels: Vec<_> = saved.iter().map(|loan| loan.terms.budget_label()).collect();
    let label_counts = count_labels(&labels);
    // What is in the brackets, for the labels that need them
    let longer: Vec<Option<String>> = labels
        .iter()
        .zip(saved)
        .map(|(label, loan)| {
            let label = label.as_ref()?;
            (label_counts.get(label.as_str()) > Some(&1))
                .then(|| format!("{label} ({}", loan.terms.describe_apart()))
        })
        .collect();
    let longer_counts = count_labels(&longer);
    let mut numbers: HashMap<&str, u32> = HashMap::new();
    labels
        .into_iter()
        .zip(&longer)
        .map(|(label, longer)| match longer {
            Some(longer) if longer_counts.get(longer.as_str()) > Some(&1) => {
                let number = numbers.entry(longer).or_default();
                *number += 1;
                Some(format!("{longer}, no. {number})"))
            }
            Some(longer) => Some(format!("{longer})")),
            None => label,
        })
        .collect()
}

fn count_labels(labels: &[Option<String>]) -> HashMap<&str, u32> {
    let mut counts = HashMap::new();
    for label in labels.iter().flatten() {
        *counts.entry(label.as_str()).or_default() += 1;
    }
    counts
}

#[cfg(test)]
mod tests {
    use chrono::NaiveDateTime;
    use serde_json::{Value, json};

    use super::*;
    use crate::dates::DATE_FORMAT;
    use crate::entries::model::{EntryDetails, OCCURRED_AT_FORMAT};
    use crate::pesos::MAX_AMOUNT_CENTAVOS;

    const TODAY: &str = "2026-12-24";
    const WALLET: i64 = 1;
    const GCASH: i64 = 2;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, DATE_FORMAT).unwrap()
    }

    fn plan(payment_count: u32, interval: Interval) -> PaymentPlan {
        PaymentPlan {
            payment_count,
            interval,
        }
    }

    fn loan(id: i64, name: &str, amount_centavos: i64, kind: LoanKind) -> SavedLoan {
        SavedLoan {
            id,
            terms: LoanTerms {
                name: name.to_owned(),
                amount_centavos,
                kind,
            },
            movements: Vec::new(),
        }
    }

    /// 12 payments of ₱1,500.00, of which 3 were already made.
    fn installment(id: i64, name: &str, next_due_date: &str) -> SavedLoan {
        let kind = LoanKind::Installment {
            plan: plan(12, Interval::Monthly),
            paid_before_count: 3,
            next_due_date: day(next_due_date),
        };
        loan(id, name, 150_000, kind)
    }

    fn borrowed(id: i64, name: &str, date: &str, plan: Option<PaymentPlan>) -> SavedLoan {
        let origin = Origin {
            account_id: GCASH,
            date: day(date),
        };
        loan(id, name, 100_000, LoanKind::Borrowed { origin, plan })
    }

    fn lent(id: i64, name: &str) -> SavedLoan {
        let origin = Origin {
            account_id: GCASH,
            date: day(TODAY),
        };
        loan(id, name, 50_000, LoanKind::Lent { origin })
    }

    fn sum(movement: LoanMovement, account_id: i64, count: u32, centavos: i64) -> MovementSum {
        MovementSum {
            movement,
            account_id,
            count,
            centavos,
        }
    }

    fn with(saved: SavedLoan, movements: &[MovementSum]) -> SavedLoan {
        SavedLoan {
            movements: movements.to_vec(),
            ..saved
        }
    }

    fn describe(saved: &SavedLoan, today: &str) -> Loan {
        list_loans(std::slice::from_ref(saved), day(today)).remove(0)
    }

    #[test]
    fn a_loan_matches_the_shared_example() {
        let saved = with(
            borrowed(12, "Ana", "2026-11-24", Some(plan(3, Interval::Monthly))),
            &[
                sum(LoanMovement::Payment, WALLET, 1, 33_333),
                sum(LoanMovement::Borrowing, GCASH, 1, 100_000),
            ],
        );

        let expected: Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/loan.json")).unwrap();
        assert_eq!(json!(describe(&saved, TODAY)), expected);
    }

    fn entry(id: i64, movement: LoanMovement, account_id: i64, centavos: i64, at: &str) -> Entry {
        Entry {
            id,
            details: EntryDetails {
                kind: EntryKind::Loan {
                    movement,
                    loan_id: 12,
                },
                amount_centavos: centavos,
                account_id,
                note: None,
                occurred_at: NaiveDateTime::parse_from_str(at, OCCURRED_AT_FORMAT).unwrap(),
            },
        }
    }

    #[test]
    fn the_details_match_the_shared_example() {
        let saved = with(
            borrowed(12, "Ana", "2026-11-24", Some(plan(3, Interval::Monthly))),
            &[
                sum(LoanMovement::Payment, WALLET, 1, 33_333),
                sum(LoanMovement::Borrowing, GCASH, 1, 100_000),
            ],
        );
        let history = vec![
            entry(
                31,
                LoanMovement::Payment,
                WALLET,
                33_333,
                "2026-12-20T09:15",
            ),
            entry(
                20,
                LoanMovement::Borrowing,
                GCASH,
                100_000,
                "2026-11-24T18:30",
            ),
        ];

        let details = LoanDetails::new(&saved, describe(&saved, TODAY), history, day(TODAY));

        let expected: Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/loan-details.json"))
                .unwrap();
        assert_eq!(json!(details), expected);
    }

    /// A payment pays the earliest due date that is not paid yet, whatever date it has itself
    #[test]
    fn paid_due_dates_have_their_payments_in_the_order_in_which_those_were_recorded() {
        let saved = with(
            borrowed(12, "Ana", "2026-11-01", Some(plan(4, Interval::Weekly))),
            &[sum(LoanMovement::Payment, WALLET, 2, 55_000)],
        );
        let history = vec![
            entry(
                31,
                LoanMovement::Payment,
                WALLET,
                30_000,
                "2026-12-20T09:15",
            ),
            entry(
                32,
                LoanMovement::Payment,
                WALLET,
                25_000,
                "2026-12-01T09:15",
            ),
        ];

        let details = LoanDetails::new(&saved, describe(&saved, TODAY), history, day("2026-11-22"));

        let due_dates: Vec<_> = details
            .due_dates
            .iter()
            .map(|due| (due.number, due.date, due.amount_centavos, due.status))
            .collect();
        assert_eq!(
            due_dates,
            [
                (1, day("2026-11-08"), 30_000, DueDateStatus::Paid),
                (2, day("2026-11-15"), 25_000, DueDateStatus::Paid),
                // Due today, so not overdue yet
                (3, day("2026-11-22"), 25_000, DueDateStatus::Unpaid),
                (4, day("2026-11-29"), 20_000, DueDateStatus::Unpaid),
            ]
        );
    }

    #[test]
    fn an_installment_loan_counts_payments_already_made() {
        let new = describe(&installment(1, "Home Credit", "2027-01-15"), TODAY);
        assert_eq!(new.total_centavos, 1_800_000);
        assert_eq!(new.paid_centavos, 450_000);
        assert_eq!(new.left_centavos, 1_350_000);
        assert_eq!((new.paid_count, new.payment_count), (Some(3), Some(12)));
        assert_eq!(new.next_due_date, Some(day("2027-01-15")));
        assert_eq!(new.next_payment_centavos, Some(150_000));
        assert!(!new.has_payments);
        assert!(new.undone_changes.is_empty());

        let paid_once = with(
            installment(1, "Home Credit", "2027-01-15"),
            &[sum(LoanMovement::Payment, WALLET, 1, 150_000)],
        );
        let paid_once = describe(&paid_once, TODAY);
        assert_eq!(paid_once.paid_centavos, 600_000);
        assert_eq!(paid_once.paid_count, Some(4));
        assert_eq!(paid_once.next_due_date, Some(day("2027-02-15")));
        assert!(paid_once.has_payments);

        let paid = with(
            installment(1, "Home Credit", "2027-01-15"),
            &[sum(LoanMovement::Payment, WALLET, 9, 1_350_000)],
        );
        let paid = describe(&paid, TODAY);
        assert_eq!(paid.left_centavos, 0);
        assert_eq!(paid.paid_count, Some(12));
        assert_eq!(paid.status, LoanStatus::Paid);
        assert_eq!(paid.next_due_date, None);
        assert_eq!(paid.next_payment_centavos, None);
    }

    #[test]
    fn personal_loans_without_a_schedule_only_have_what_is_paid_and_left() {
        for (saved, payment, total) in [
            (
                borrowed(1, "Ana", TODAY, None),
                LoanMovement::Payment,
                100_000,
            ),
            (lent(1, "Ben"), LoanMovement::Repayment, 50_000),
        ] {
            let partly_paid = describe(
                &with(saved.clone(), &[sum(payment, WALLET, 2, 20_000)]),
                "2030-01-01",
            );
            assert_eq!(partly_paid.total_centavos, total);
            assert_eq!(partly_paid.paid_centavos, 20_000);
            assert_eq!(partly_paid.left_centavos, total - 20_000);
            assert_eq!(partly_paid.payment_count, None);
            assert_eq!(partly_paid.paid_count, None);
            assert_eq!(partly_paid.interval, None);
            assert_eq!(partly_paid.next_due_date, None);
            assert_eq!(partly_paid.next_payment_centavos, None);
            assert_eq!(partly_paid.status, LoanStatus::Open);

            let paid = describe(&with(saved, &[sum(payment, WALLET, 2, total)]), TODAY);
            assert_eq!(paid.status, LoanStatus::Paid);
        }
    }

    #[test]
    fn the_last_payment_of_an_uneven_loan_has_the_rest() {
        let three = Some(plan(3, Interval::Weekly));
        for (paid_count, paid_centavos, next_date, next_centavos) in [
            (0, 0, "2026-12-31", 33_333),
            (1, 33_333, "2027-01-07", 33_333),
            (2, 66_666, "2027-01-14", 33_334),
        ] {
            let saved = with(
                borrowed(1, "Ana", TODAY, three),
                &[sum(LoanMovement::Payment, GCASH, paid_count, paid_centavos)],
            );
            let described = describe(&saved, TODAY);
            assert_eq!(described.next_due_date, Some(day(next_date)));
            assert_eq!(described.next_payment_centavos, Some(next_centavos));
        }
    }

    #[test]
    fn the_largest_loan_is_exact() {
        let kind = LoanKind::Installment {
            plan: plan(3_650, Interval::Daily),
            paid_before_count: 1,
            next_due_date: day(TODAY),
        };
        let largest = describe(&loan(1, "House", MAX_AMOUNT_CENTAVOS, kind), TODAY);
        assert_eq!(largest.total_centavos, 364_999_999_996_350);
        assert_eq!(largest.paid_centavos, 99_999_999_999);
        assert_eq!(largest.left_centavos, 364_899_999_996_351);
        assert_eq!(largest.next_payment_centavos, Some(99_999_999_999));
    }

    #[test]
    fn a_loan_is_overdue_from_the_day_after_its_due_date() {
        let saved = installment(1, "Home Credit", "2027-01-15");
        for (today, status) in [
            ("2027-01-14", LoanStatus::Open),
            ("2027-01-15", LoanStatus::Open),
            ("2027-01-16", LoanStatus::Overdue),
        ] {
            assert_eq!(describe(&saved, today).status, status, "on {today}");
        }
    }

    /// FR-031
    #[test]
    fn loans_are_listed_by_their_earliest_unpaid_due_date() {
        let paid_centavos = 1_350_000;
        let paid = |id| {
            with(
                installment(id, "Paid", "2020-01-01"),
                &[sum(LoanMovement::Payment, WALLET, 9, paid_centavos)],
            )
        };
        let saved = [
            paid(1),
            lent(2, "Ben"),
            installment(3, "Later", "2027-02-01"),
            installment(4, "Tie", "2027-01-15"),
            installment(5, "Tie", "2027-01-15"),
            installment(6, "Overdue", "2026-01-15"),
            borrowed(7, "Ana", "2020-01-01", None),
            paid(8),
        ];

        let ids: Vec<i64> = list_loans(&saved, day(TODAY))
            .iter()
            .map(|loan| loan.id)
            .collect();
        assert_eq!(ids, [6, 5, 4, 3, 7, 2, 8, 1]);
    }

    #[test]
    fn deleting_a_loan_undoes_what_it_did_to_each_account() {
        let change = |account_id, centavos| BalanceChange {
            account_id,
            centavos,
        };
        for (saved, expected) in [
            (borrowed(1, "Ana", TODAY, None), vec![]),
            (
                with(
                    borrowed(1, "Ana", TODAY, None),
                    &[sum(LoanMovement::Borrowing, GCASH, 1, 100_000)],
                ),
                vec![change(GCASH, -100_000)],
            ),
            (
                with(
                    borrowed(1, "Ana", TODAY, None),
                    &[
                        sum(LoanMovement::Payment, WALLET, 2, 5_000),
                        sum(LoanMovement::Borrowing, GCASH, 1, 100_000),
                        sum(LoanMovement::Payment, GCASH, 1, 20_000),
                    ],
                ),
                vec![change(WALLET, 5_000), change(GCASH, -80_000)],
            ),
            (
                with(
                    lent(1, "Ben"),
                    &[
                        sum(LoanMovement::Repayment, WALLET, 1, 10_000),
                        sum(LoanMovement::Lending, GCASH, 1, 50_000),
                    ],
                ),
                vec![change(WALLET, -10_000), change(GCASH, 50_000)],
            ),
            // An account that gets back exactly what it gave stays the same
            (
                with(
                    lent(1, "Ben"),
                    &[
                        sum(LoanMovement::Lending, GCASH, 1, 50_000),
                        sum(LoanMovement::Repayment, GCASH, 1, 50_000),
                    ],
                ),
                vec![],
            ),
        ] {
            let has_origin = saved.movements.iter().any(|sum| {
                [LoanMovement::Borrowing, LoanMovement::Lending].contains(&sum.movement)
            });
            let described = describe(&saved, TODAY);
            assert_eq!(described.undone_changes, expected);
            assert_eq!(described.changed_balance, has_origin);
        }
    }

    fn labels_of(saved: &[SavedLoan]) -> Vec<Option<String>> {
        let mut loans = list_loans(saved, day(TODAY));
        loans.sort_by_key(|loan| loan.id);
        loans
            .into_iter()
            .map(|loan| loan.budget_category.map(|category| category.label))
            .collect()
    }

    #[test]
    fn a_loan_is_called_by_its_name_or_as_a_debt_in_a_budget() {
        assert_eq!(
            labels_of(&[
                installment(1, "Home Credit", TODAY),
                borrowed(2, "Ana", TODAY, None),
                borrowed(3, "James", TODAY, None),
                lent(4, "Ben"),
                lent(5, "Ana"),
            ]),
            [
                Some("Home Credit".to_owned()),
                Some("Ana's debt".to_owned()),
                Some("James's debt".to_owned()),
                None,
                None,
            ]
        );
        let described = describe(&installment(12, "Home Credit", TODAY), TODAY);
        assert_eq!(described.budget_category.unwrap().key, "loan-12");
    }

    #[test]
    fn loans_with_the_same_label_also_have_their_total_and_date() {
        let mut smaller = borrowed(2, "Ana", "2026-11-05", None);
        smaller.terms.amount_centavos = 5_050;
        let label = |text: &str| Some(text.to_owned());
        assert_eq!(
            labels_of(&[
                borrowed(1, "Ana", TODAY, None),
                smaller,
                installment(3, "Home Credit", TODAY),
                installment(4, "Home Credit", "2027-01-15"),
                installment(5, "Shopee", TODAY),
                // Not a person, but called the same
                installment(6, "Ana's debt", TODAY),
            ]),
            [
                label("Ana's debt (₱1,000.00, Dec 24, 2026)"),
                label("Ana's debt (₱50.50, Nov 5, 2026)"),
                label("Home Credit (₱18,000.00, no. 1)"),
                label("Home Credit (₱18,000.00, no. 2)"),
                label("Shopee"),
                label("Ana's debt (₱18,000.00)"),
            ]
        );
        assert_eq!(
            labels_of(&[
                borrowed(1, "Ana", TODAY, None),
                borrowed(2, "Ana", TODAY, None),
            ]),
            [
                label("Ana's debt (₱1,000.00, Dec 24, 2026, no. 1)"),
                label("Ana's debt (₱1,000.00, Dec 24, 2026, no. 2)"),
            ]
        );
    }
}
