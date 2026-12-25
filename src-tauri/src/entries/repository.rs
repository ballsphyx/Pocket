//! Reading and changing saved entries.

use chrono::{NaiveDate, NaiveDateTime};
use rusqlite::{Connection, OptionalExtension, Row, TransactionBehavior, params};
use serde::Serialize;

use super::model::{
    Category, Entry, EntryDetails, EntryKind, EntryType, LoanMovement, OCCURRED_AT_FORMAT,
};
use super::validation::BELONGS_TO_LOAN;
use crate::accounts::model::Account;
use crate::accounts::repository::read_accounts;
use crate::budgets::model::Budget;
use crate::budgets::owed_loans::{OfferedRange, OwedLoans};
use crate::budgets::repository::read_budgets;
use crate::database::read_known_text;
use crate::dates::serialize_date;
use crate::error::CommandError;
use crate::loans::model::{Loan, LoanDetails, SavedLoan, list_loans};
use crate::loans::repository::read_saved_loans;

/// How many of the entries added last the home page shows.
const RECENTLY_ADDED_COUNT: i64 = 10;

/// What the pages show: the accounts, the newest entries, whether there are more, the entries added
/// last, the balance of all accounts together, every budget, and every loan.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    /// In the order in which they were added.
    pub accounts: Vec<Account>,
    pub entries: Vec<Entry>,
    pub has_more: bool,
    /// Last added first, whatever their date and time.
    pub recently_added: Vec<Entry>,
    pub balance_centavos: i64,
    /// The day for which the budgets and presets were worked out.
    #[serde(serialize_with = "serialize_date")]
    pub today: NaiveDate,
    /// In the order in which they are listed.
    pub budgets: Vec<Budget>,
    pub budget_presets: Vec<OfferedRange>,
    /// In the order in which they are listed.
    pub loans: Vec<Loan>,
    /// None when none was asked for, or when it no longer exists.
    pub open_loan: Option<LoanDetails>,
}

/// Saves the entry that `create` makes. It is given the accounts as they are at that moment.
pub fn insert_entry(
    connection: &mut Connection,
    create: impl FnOnce(&[Account]) -> Result<EntryDetails, CommandError>,
) -> Result<Entry, CommandError> {
    // Starting as a writer keeps the accounts from changing before the entry is saved
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let details = create(&read_accounts(&transaction)?)?;
    let entry = add_entry(&transaction, details)?;
    transaction.commit()?;
    Ok(entry)
}

/// Adds an entry as a part of the transaction that `connection` is in.
pub fn add_entry(connection: &Connection, details: EntryDetails) -> Result<Entry, rusqlite::Error> {
    connection.execute(
        "INSERT INTO entries
             (entry_type, amount_centavos, category, account_id, to_account_id, note, occurred_at,
              loan_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            details.kind.entry_type().key(),
            details.amount_centavos,
            details.kind.category().map(Category::key),
            details.account_id,
            details.kind.to_account_id(),
            details.note,
            details.occurred_at.format(OCCURRED_AT_FORMAT).to_string(),
            details.kind.loan_id(),
        ],
    )?;
    Ok(Entry {
        id: connection.last_insert_rowid(),
        details,
    })
}

/// Replaces a saved entry with what `revise` makes of it and the accounts. An error leaves the entry
/// unchanged.
pub fn update_entry(
    connection: &mut Connection,
    id: i64,
    revise: impl FnOnce(&Entry, &[Account]) -> Result<EntryDetails, CommandError>,
) -> Result<Entry, CommandError> {
    // Starting as a writer keeps both from changing between reading and replacing it
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let stored = find_entry(&transaction, id)?;
    refuse_loan_entry(&stored)?;
    let details = revise(&stored, &read_accounts(&transaction)?)?;
    transaction.execute(
        "UPDATE entries
         SET entry_type = ?2, amount_centavos = ?3, category = ?4, account_id = ?5,
             to_account_id = ?6, note = ?7, occurred_at = ?8
         WHERE id = ?1",
        params![
            id,
            details.kind.entry_type().key(),
            details.amount_centavos,
            details.kind.category().map(Category::key),
            details.account_id,
            details.kind.to_account_id(),
            details.note,
            details.occurred_at.format(OCCURRED_AT_FORMAT).to_string(),
        ],
    )?;
    transaction.commit()?;
    Ok(Entry { id, details })
}

pub fn delete_entry(connection: &mut Connection, id: i64) -> Result<(), CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    refuse_loan_entry(&find_entry(&transaction, id)?)?;
    transaction.execute("DELETE FROM entries WHERE id = ?1", [id])?;
    transaction.commit()?;
    Ok(())
}

/// Money of a loan can only be changed together with that loan.
fn refuse_loan_entry(entry: &Entry) -> Result<(), CommandError> {
    match entry.details.kind {
        EntryKind::Loan { .. } => Err(CommandError::InUse {
            message: BELONGS_TO_LOAN.to_owned(),
        }),
        _ => Ok(()),
    }
}

fn find_entry(connection: &Connection, id: i64) -> Result<Entry, CommandError> {
    connection
        .query_row(
            "SELECT id, entry_type, amount_centavos, category, account_id, to_account_id, note,
                    occurred_at, loan_id
             FROM entries
             WHERE id = ?1",
            [id],
            read_entry,
        )
        .optional()?
        .ok_or_else(entry_not_found)
}

fn entry_not_found() -> CommandError {
    CommandError::NotFound {
        message: "This no longer exists.".to_owned(),
    }
}

/// Reads the accounts, the newest entries, up to `limit` of them, the entries added last, and the budgets and
/// loans as they are on the day `today`, all from the same point in time.
pub fn read_overview(
    connection: &mut Connection,
    limit: u32,
    loan_id: Option<i64>,
    today: NaiveDate,
) -> Result<Overview, CommandError> {
    let transaction = connection.transaction()?;

    // One more than needed shows whether there are more, without counting them all
    let mut entries = read_newest_entries(&transaction, i64::from(limit) + 1)?;
    let has_more = entries.len() > limit as usize;
    entries.truncate(limit as usize);

    let accounts = read_accounts(&transaction)?;
    let saved_loans = read_saved_loans(&transaction)?;
    let owed_loans = OwedLoans::new(&saved_loans);
    let loans = list_loans(&saved_loans, today);
    let open_loan = match loan_id {
        Some(id) => read_loan_details(&transaction, &saved_loans, &loans, id, today)?,
        None => None,
    };

    Ok(Overview {
        entries,
        has_more,
        recently_added: read_recently_added_entries(&transaction)?,
        balance_centavos: accounts
            .iter()
            .map(|account| account.balance_centavos)
            .sum(),
        accounts,
        today,
        budgets: read_budgets(&transaction, &owed_loans, today)?,
        budget_presets: owed_loans.offer_presets(today),
        loans,
        open_loan,
    })
}

/// The details of one of the loans that were just read, or none if it is not among them.
fn read_loan_details(
    connection: &Connection,
    saved_loans: &[SavedLoan],
    loans: &[Loan],
    id: i64,
    today: NaiveDate,
) -> Result<Option<LoanDetails>, rusqlite::Error> {
    let saved = saved_loans.iter().find(|loan| loan.id == id);
    let loan = loans.iter().find(|loan| loan.id == id);
    let Some((saved, loan)) = saved.zip(loan) else {
        return Ok(None);
    };
    let history = read_loan_entries(connection, id)?;
    Ok(Some(LoanDetails::new(saved, loan.clone(), history, today)))
}

fn read_loan_entries(connection: &Connection, loan_id: i64) -> Result<Vec<Entry>, rusqlite::Error> {
    connection
        .prepare(
            "SELECT id, entry_type, amount_centavos, category, account_id, to_account_id, note,
                    occurred_at, loan_id
             FROM entries
             WHERE loan_id = ?1
             ORDER BY occurred_at DESC, id DESC",
        )?
        .query_map([loan_id], read_entry)?
        .collect()
}

fn read_newest_entries(connection: &Connection, limit: i64) -> Result<Vec<Entry>, rusqlite::Error> {
    connection
        .prepare(
            "SELECT id, entry_type, amount_centavos, category, account_id, to_account_id, note,
                    occurred_at, loan_id
             FROM entries
             ORDER BY occurred_at DESC, id DESC
             LIMIT ?1",
        )?
        .query_map([limit], read_entry)?
        .collect()
}

/// IDs are never used again and never change, so they give the order in which entries were added.
fn read_recently_added_entries(connection: &Connection) -> Result<Vec<Entry>, rusqlite::Error> {
    connection
        .prepare(
            "SELECT id, entry_type, amount_centavos, category, account_id, to_account_id, note,
                    occurred_at, loan_id
             FROM entries
             ORDER BY id DESC
             LIMIT ?1",
        )?
        .query_map([RECENTLY_ADDED_COUNT], read_entry)?
        .collect()
}

pub(crate) fn read_entry(row: &Row<'_>) -> Result<Entry, rusqlite::Error> {
    let entry_type = read_known_text(row, "entry_type", EntryType::from_key)?;
    let read_category = || read_known_text(row, "category", |key| entry_type.find_category(key));
    let kind = match entry_type {
        EntryType::Income => EntryKind::Income {
            category: read_category()?,
        },
        EntryType::Expense => EntryKind::Expense {
            category: read_category()?,
        },
        EntryType::Transfer => EntryKind::Transfer {
            to_account_id: row.get("to_account_id")?,
        },
        EntryType::Adjustment => EntryKind::Adjustment,
        EntryType::Borrowing | EntryType::Lending | EntryType::Payment | EntryType::Repayment => {
            EntryKind::Loan {
                movement: read_known_text(row, "entry_type", LoanMovement::from_key)?,
                loan_id: row.get("loan_id")?,
            }
        }
    };
    Ok(Entry {
        id: row.get("id")?,
        details: EntryDetails {
            kind,
            amount_centavos: row.get("amount_centavos")?,
            account_id: row.get("account_id")?,
            note: row.get("note")?,
            occurred_at: read_known_text(row, "occurred_at", |text| {
                NaiveDateTime::parse_from_str(text, OCCURRED_AT_FORMAT).ok()
            })?,
        },
    })
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::accounts::model::{AccountType, AccountUses, describe_empty, describe_use};
    use crate::budgets::date_range::DateRange;
    use crate::budgets::model::{BudgetCategory, BudgetDetails, DaySum, PlannedExpense};
    use crate::loans::model::{LoanKind, LoanTerms, PaymentPlan, SavedLoan};
    use crate::loans::schedule::Interval;

    #[test]
    fn an_overview_matches_the_shared_example() {
        let occurred_at = |text| NaiveDateTime::parse_from_str(text, OCCURRED_AT_FORMAT).unwrap();
        let expense = Entry {
            id: 7,
            details: EntryDetails {
                kind: EntryKind::Expense {
                    category: Category::Food,
                },
                amount_centavos: 1250,
                account_id: 1,
                note: None,
                occurred_at: occurred_at("2026-12-23T18:30"),
            },
        };
        let income = Entry {
            id: 8,
            details: EntryDetails {
                kind: EntryKind::Income {
                    category: Category::Salary,
                },
                amount_centavos: 200_000,
                account_id: 2,
                note: None,
                occurred_at: occurred_at("2026-12-01T09:05"),
            },
        };
        let transfer = Entry {
            id: 9,
            details: EntryDetails {
                kind: EntryKind::Transfer { to_account_id: 1 },
                amount_centavos: 50_000,
                account_id: 2,
                note: None,
                occurred_at: occurred_at("2026-12-02T10:00"),
            },
        };
        let account = |id, name: &str, account_type, balance_centavos, in_use_message| Account {
            id,
            name: name.to_owned(),
            account_type,
            balance_centavos,
            in_use_message,
            empty_message: describe_empty(balance_centavos),
        };
        let day = |month, day| NaiveDate::from_ymd_opt(2026, month, day).unwrap();
        let today = day(12, 24);
        let day_sum = |entry: &Entry| DaySum {
            day: entry.details.occurred_at.date(),
            kind: entry.details.kind,
            centavos: entry.details.amount_centavos,
        };
        let home_credit = SavedLoan {
            id: 3,
            terms: LoanTerms {
                name: "Home Credit".to_owned(),
                amount_centavos: 150_000,
                kind: LoanKind::Installment {
                    plan: PaymentPlan {
                        payment_count: 12,
                        interval: Interval::Monthly,
                    },
                    paid_before_count: 3,
                    next_due_date: NaiveDate::from_ymd_opt(2027, 1, 15).unwrap(),
                },
            },
            movements: Vec::new(),
        };
        let owed_loans = OwedLoans::new(std::slice::from_ref(&home_credit));
        let december = Budget::calculate(
            1,
            BudgetDetails {
                name: "December".to_owned(),
                range: DateRange {
                    start_date: day(12, 1),
                    end_date: day(12, 31),
                },
                expected_income_centavos: 2_000_000,
                planned_expenses: [
                    (BudgetCategory::Expense(Category::Food), 600_000),
                    (BudgetCategory::Loan(3), 150_000),
                ]
                .map(|(category, amount_centavos)| PlannedExpense {
                    category,
                    amount_centavos,
                    deleted_loan_label: None,
                })
                .into(),
            },
            &[day_sum(&expense), day_sum(&income)],
            &owed_loans,
            today,
        );
        let overview = Overview {
            accounts: vec![
                account(
                    1,
                    "Wallet",
                    AccountType::Cash,
                    48_750,
                    describe_use(
                        "Wallet",
                        &AccountUses {
                            entries: 1,
                            transfers: 1,
                            ..AccountUses::default()
                        },
                    ),
                ),
                account(2, "GCash", AccountType::EWallet, 150_000, None),
            ],
            entries: vec![expense.clone(), transfer.clone(), income.clone()],
            has_more: true,
            recently_added: vec![transfer, income, expense],
            balance_centavos: 198_750,
            today,
            budgets: vec![december],
            budget_presets: owed_loans.offer_presets(today),
            loans: list_loans(&[home_credit], today),
            open_loan: None,
        };

        let expected: Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/overview.json")).unwrap();
        assert_eq!(json!(overview), expected);
    }
}
