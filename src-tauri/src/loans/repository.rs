//! Reading and changing saved loans and their payments.

use std::collections::BTreeMap;

use chrono::{NaiveDate, NaiveDateTime};
use rusqlite::{Connection, Row, Transaction, TransactionBehavior, params};

use super::model::{
    Loan, LoanKind, LoanTerms, MovementSum, Origin, PaymentPlan, SavedLoan, find_budget_labels,
    list_loans,
};
use super::schedule::Interval;
use super::validation::CheckedLoan;
use crate::accounts::model::Account;
use crate::accounts::repository::read_accounts;
use crate::database::read_known_text;
use crate::dates::{read_date, write_date};
use crate::entries::model::{Entry, EntryDetails, EntryKind, LoanMovement, OCCURRED_AT_FORMAT};
use crate::entries::repository::add_entry;
use crate::error::CommandError;

/// Saves a loan together with the money that it moves. `validate` gets the accounts as they are at that moment.
pub fn insert_loan(
    connection: &mut Connection,
    now: NaiveDateTime,
    validate: impl FnOnce(&[Account]) -> Result<CheckedLoan, CommandError>,
) -> Result<Loan, CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let checked = validate(&read_accounts(&transaction)?)?;
    save_terms(
        &transaction,
        "INSERT INTO loans
             (id, kind, name, amount_centavos, account_id, loan_date, payment_count, paid_before_count,
              next_due_date, payment_interval)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        None,
        &checked.terms,
    )?;
    let id = transaction.last_insert_rowid();
    if checked.changes_balance {
        insert_first_movement(&transaction, id, &checked.terms, now)?;
    }
    let loan = describe_loan(&transaction, id, now.date())?;
    transaction.commit()?;
    Ok(loan)
}

/// Replaces everything about a loan without payments, and moves the money accordingly. `validate` gets the loan and
/// the accounts as they are at that moment.
pub fn update_loan(
    connection: &mut Connection,
    id: i64,
    now: NaiveDateTime,
    validate: impl FnOnce(&SavedLoan, &[Account]) -> Result<CheckedLoan, CommandError>,
) -> Result<Loan, CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let stored = find_saved_loan(&transaction, id)?;
    if stored.count_payments() > 0 {
        return Err(CommandError::InUse {
            message: "This loan has payments. Delete them before you change anything but its name."
                .to_owned(),
        });
    }
    let checked = validate(&stored, &read_accounts(&transaction)?)?;
    save_terms(
        &transaction,
        "UPDATE loans
         SET kind = ?2, name = ?3, amount_centavos = ?4, account_id = ?5, loan_date = ?6,
             payment_count = ?7, paid_before_count = ?8, next_due_date = ?9, payment_interval = ?10
         WHERE id = ?1",
        Some(id),
        &checked.terms,
    )?;
    match (stored.changed_balance(), checked.changes_balance) {
        (false, false) => {}
        (false, true) => insert_first_movement(&transaction, id, &checked.terms, now)?,
        (true, false) => {
            transaction.execute("DELETE FROM entries WHERE loan_id = ?1", [id])?;
        }
        (true, true) => update_first_movement(&transaction, &stored, &checked.terms, now)?,
    }
    let loan = describe_loan(&transaction, id, now.date())?;
    transaction.commit()?;
    Ok(loan)
}

/// Changes only the name, which must be a valid one.
pub fn rename_loan(
    connection: &mut Connection,
    id: i64,
    name: &str,
    today: NaiveDate,
) -> Result<Loan, CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    transaction.execute(
        "UPDATE loans SET name = ?2 WHERE id = ?1",
        params![id, name],
    )?;
    let loan = describe_loan(&transaction, id, today)?;
    transaction.commit()?;
    Ok(loan)
}

/// Deletes a loan with all of its entries. Budgets keep what they planned for it, with the label that it has now.
pub fn delete_loan(connection: &mut Connection, id: i64) -> Result<(), CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let loans = read_saved_loans(&transaction)?;
    let label = loans
        .iter()
        .zip(find_budget_labels(&loans))
        .find_map(|(loan, label)| (loan.id == id).then_some(label))
        .ok_or_else(loan_not_found)?;
    transaction.execute(
        "UPDATE planned_loans SET deleted_loan_label = ?2 WHERE loan_id = ?1",
        params![id, label],
    )?;
    // Its entries go with it
    transaction.execute("DELETE FROM loans WHERE id = ?1", [id])?;
    transaction.commit()?;
    Ok(())
}

/// Runs a statement that takes the ID and then every column of a loan.
fn save_terms(
    transaction: &Transaction<'_>,
    sql: &str,
    id: Option<i64>,
    terms: &LoanTerms,
) -> Result<(), rusqlite::Error> {
    let LoanTerms {
        name,
        amount_centavos,
        kind,
    } = terms;
    let origin = kind.origin();
    let plan = kind.plan();
    let next_due_date = match kind {
        LoanKind::Installment { next_due_date, .. } => Some(write_date(*next_due_date)),
        LoanKind::Borrowed { .. } | LoanKind::Lent { .. } => None,
    };
    transaction.execute(
        sql,
        params![
            id,
            kind.key(),
            name,
            amount_centavos,
            origin.map(|origin| origin.account_id),
            origin.map(|origin| write_date(origin.date)),
            plan.map(|plan| plan.payment_count),
            kind.paid_before_count(),
            next_due_date,
            plan.map(|plan| plan.interval.key()),
        ],
    )?;
    Ok(())
}

/// Moves the money that was borrowed or lent. An installment loan has none.
fn insert_first_movement(
    transaction: &Transaction<'_>,
    loan_id: i64,
    terms: &LoanTerms,
    now: NaiveDateTime,
) -> Result<(), rusqlite::Error> {
    if let Some((movement, origin)) = terms.kind.first_movement().zip(terms.kind.origin()) {
        add_entry(
            transaction,
            EntryDetails {
                kind: EntryKind::Loan { movement, loan_id },
                amount_centavos: terms.amount_centavos,
                account_id: origin.account_id,
                note: None,
                occurred_at: origin.date.and_time(now.time()),
            },
        )?;
    }
    Ok(())
}

/// Corrects the money that was borrowed or lent. Its time of day only changes with its date.
fn update_first_movement(
    transaction: &Transaction<'_>,
    stored: &SavedLoan,
    terms: &LoanTerms,
    now: NaiveDateTime,
) -> Result<(), rusqlite::Error> {
    let Some(origin) = terms.kind.origin() else {
        return Ok(());
    };
    let new_time = (!stored.is_from(origin.date)).then(|| {
        origin
            .date
            .and_time(now.time())
            .format(OCCURRED_AT_FORMAT)
            .to_string()
    });
    transaction.execute(
        "UPDATE entries
         SET amount_centavos = ?2, account_id = ?3, occurred_at = COALESCE(?4, occurred_at)
         WHERE loan_id = ?1",
        params![
            stored.id,
            terms.amount_centavos,
            origin.account_id,
            new_time
        ],
    )?;
    Ok(())
}

/// Saves a payment. `validate` gets the loan and the accounts as they are at that moment.
pub fn insert_payment(
    connection: &mut Connection,
    loan_id: i64,
    validate: impl FnOnce(&SavedLoan, &[Account]) -> Result<EntryDetails, CommandError>,
) -> Result<Entry, CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let loan = find_saved_loan(&transaction, loan_id)?;
    let details = validate(&loan, &read_accounts(&transaction)?)?;
    let payment = add_entry(&transaction, details)?;
    transaction.commit()?;
    Ok(payment)
}

/// Deletes a payment that was recorded. Nothing else is found, not even other entries of a loan.
pub fn delete_payment(connection: &mut Connection, id: i64) -> Result<(), CommandError> {
    let deleted_count = connection.execute(
        "DELETE FROM entries WHERE id = ?1 AND entry_type IN ('payment', 'repayment')",
        [id],
    )?;
    if deleted_count == 0 {
        return Err(CommandError::NotFound {
            message: "This payment no longer exists.".to_owned(),
        });
    }
    Ok(())
}

fn find_saved_loan(connection: &Connection, id: i64) -> Result<SavedLoan, CommandError> {
    read_saved_loans(connection)?
        .into_iter()
        .find(|loan| loan.id == id)
        .ok_or_else(loan_not_found)
}

fn loan_not_found() -> CommandError {
    CommandError::NotFound {
        message: "This loan no longer exists.".to_owned(),
    }
}

/// The loan as the overview has it, whose label also depends on the other loans.
fn describe_loan(connection: &Connection, id: i64, today: NaiveDate) -> Result<Loan, CommandError> {
    list_loans(&read_saved_loans(connection)?, today)
        .into_iter()
        .find(|loan| loan.id == id)
        .ok_or_else(loan_not_found)
}

/// Reads every loan with what its entries add up to, in the order in which they were added.
pub fn read_saved_loans(connection: &Connection) -> Result<Vec<SavedLoan>, rusqlite::Error> {
    let mut movements = read_movements(connection)?;
    connection
        .prepare(
            "SELECT id, kind, name, amount_centavos, account_id, loan_date, payment_count,
                    paid_before_count, next_due_date, payment_interval
             FROM loans
             ORDER BY id",
        )?
        .query_map([], |row| {
            let id = row.get("id")?;
            Ok(SavedLoan {
                id,
                terms: LoanTerms {
                    name: row.get("name")?,
                    amount_centavos: row.get("amount_centavos")?,
                    kind: read_kind(row)?,
                },
                movements: movements.remove(&id).unwrap_or_default(),
            })
        })?
        .collect()
}

fn read_kind(row: &Row<'_>) -> Result<LoanKind, rusqlite::Error> {
    let read_plan = || {
        Ok::<_, rusqlite::Error>(PaymentPlan {
            payment_count: row.get("payment_count")?,
            interval: read_known_text(row, "payment_interval", Interval::from_key)?,
        })
    };
    let read_origin = || {
        Ok::<_, rusqlite::Error>(Origin {
            account_id: row.get("account_id")?,
            date: read_date(row, "loan_date")?,
        })
    };
    // The names are the same as in `LoanKind::key`
    Ok(match row.get_ref("kind")?.as_str()? {
        "installment" => LoanKind::Installment {
            plan: read_plan()?,
            paid_before_count: row.get("paid_before_count")?,
            next_due_date: read_date(row, "next_due_date")?,
        },
        "borrowed" => LoanKind::Borrowed {
            origin: read_origin()?,
            plan: match row.get::<_, Option<u32>>("payment_count")? {
                Some(_) => Some(read_plan()?),
                None => None,
            },
        },
        "lent" => LoanKind::Lent {
            origin: read_origin()?,
        },
        _ => return Err(rusqlite::types::FromSqlError::InvalidType.into()),
    })
}

/// What the entries of each loan add up to, by its ID.
fn read_movements(
    connection: &Connection,
) -> Result<BTreeMap<i64, Vec<MovementSum>>, rusqlite::Error> {
    let mut by_loan: BTreeMap<i64, Vec<MovementSum>> = BTreeMap::new();
    let mut statement = connection.prepare(
        "SELECT loan_id, account_id, entry_type, COUNT(*) AS entry_count,
                SUM(amount_centavos) AS centavos
         FROM entries
         WHERE loan_id IS NOT NULL
         GROUP BY loan_id, account_id, entry_type
         ORDER BY loan_id, account_id, entry_type",
    )?;
    let mut rows = statement.query([])?;
    while let Some(row) = rows.next()? {
        by_loan
            .entry(row.get("loan_id")?)
            .or_default()
            .push(MovementSum {
                movement: read_known_text(row, "entry_type", LoanMovement::from_key)?,
                account_id: row.get("account_id")?,
                count: row.get("entry_count")?,
                centavos: row.get("centavos")?,
            });
    }
    Ok(by_loan)
}
