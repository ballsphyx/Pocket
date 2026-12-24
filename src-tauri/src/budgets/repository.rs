//! Reading and changing saved budgets.

use std::collections::BTreeMap;

use chrono::NaiveDate;
use rusqlite::{Connection, Row, Transaction, TransactionBehavior, params};

use super::date_range::{DATE_FORMAT, DateRange};
use super::model::{Budget, BudgetDetails, DaySum, PlannedExpense, sort_budgets};
use crate::database::read_known_text;
use crate::entries::model::{Category, EntryKind, EntryType};
use crate::error::CommandError;

/// Saves the budget with all of its planned expenses, or nothing.
pub fn insert_budget(
    connection: &mut Connection,
    details: &BudgetDetails,
    today: NaiveDate,
) -> Result<Budget, CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    transaction.execute(
        "INSERT INTO budgets (name, start_date, end_date, expected_income_centavos)
         VALUES (?1, ?2, ?3, ?4)",
        params![
            details.name,
            write_date(details.range.start_date),
            write_date(details.range.end_date),
            details.expected_income_centavos,
        ],
    )?;
    let id = transaction.last_insert_rowid();
    insert_planned_expenses(&transaction, id, &details.planned_expenses)?;
    let budget = read_budget(&transaction, id, today)?;
    transaction.commit()?;
    Ok(budget)
}

/// Replaces the budget and all of its planned expenses, or nothing.
pub fn update_budget(
    connection: &mut Connection,
    id: i64,
    details: &BudgetDetails,
    today: NaiveDate,
) -> Result<Budget, CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let changed_rows = transaction.execute(
        "UPDATE budgets
         SET name = ?2, start_date = ?3, end_date = ?4, expected_income_centavos = ?5
         WHERE id = ?1",
        params![
            id,
            details.name,
            write_date(details.range.start_date),
            write_date(details.range.end_date),
            details.expected_income_centavos,
        ],
    )?;
    if changed_rows == 0 {
        return Err(budget_not_found());
    }
    transaction.execute("DELETE FROM planned_expenses WHERE budget_id = ?1", [id])?;
    insert_planned_expenses(&transaction, id, &details.planned_expenses)?;
    let budget = read_budget(&transaction, id, today)?;
    transaction.commit()?;
    Ok(budget)
}

/// Deletes the budget. The database deletes its planned expenses with it.
pub fn delete_budget(connection: &Connection, id: i64) -> Result<(), CommandError> {
    match connection.execute("DELETE FROM budgets WHERE id = ?1", [id])? {
        0 => Err(budget_not_found()),
        _ => Ok(()),
    }
}

fn insert_planned_expenses(
    transaction: &Transaction<'_>,
    budget_id: i64,
    planned_expenses: &[PlannedExpense],
) -> Result<(), rusqlite::Error> {
    let mut statement = transaction.prepare(
        "INSERT INTO planned_expenses (budget_id, category, amount_centavos) VALUES (?1, ?2, ?3)",
    )?;
    for planned in planned_expenses {
        statement.execute(params![
            budget_id,
            planned.category.key(),
            planned.amount_centavos
        ])?;
    }
    Ok(())
}

/// Reads the budget with this ID, exactly as an overview would have it.
fn read_budget(connection: &Connection, id: i64, today: NaiveDate) -> Result<Budget, CommandError> {
    read_budgets(connection, today)?
        .into_iter()
        .find(|budget| budget.id == id)
        .ok_or_else(budget_not_found)
}

fn budget_not_found() -> CommandError {
    CommandError::NotFound {
        message: "This budget no longer exists.".to_owned(),
    }
}

/// Reads every budget as it is on the day `today`, in the order in which they are listed.
pub fn read_budgets(
    connection: &Connection,
    today: NaiveDate,
) -> Result<Vec<Budget>, rusqlite::Error> {
    let saved = read_saved_budgets(connection)?;
    if saved.is_empty() {
        return Ok(Vec::new());
    }
    // Read once for all budgets, because reading the entries of each takes far longer when many overlap
    let sums = read_day_sums(connection)?;
    let mut budgets: Vec<Budget> = saved
        .into_iter()
        .map(|(id, details)| Budget::calculate(id, details, &sums, today))
        .collect();
    sort_budgets(&mut budgets);
    Ok(budgets)
}

fn read_saved_budgets(
    connection: &Connection,
) -> Result<Vec<(i64, BudgetDetails)>, rusqlite::Error> {
    let mut planned_expenses = read_planned_expenses(connection)?;
    connection
        .prepare("SELECT id, name, start_date, end_date, expected_income_centavos FROM budgets")?
        .query_map([], |row| {
            let id = row.get("id")?;
            Ok((
                id,
                BudgetDetails {
                    name: row.get("name")?,
                    range: DateRange {
                        start_date: read_date(row, "start_date")?,
                        end_date: read_date(row, "end_date")?,
                    },
                    expected_income_centavos: row.get("expected_income_centavos")?,
                    planned_expenses: planned_expenses.remove(&id).unwrap_or_default(),
                },
            ))
        })?
        .collect()
}

/// The planned expenses of each budget by its ID, in display order.
fn read_planned_expenses(
    connection: &Connection,
) -> Result<BTreeMap<i64, Vec<PlannedExpense>>, rusqlite::Error> {
    let mut by_budget: BTreeMap<i64, Vec<PlannedExpense>> = BTreeMap::new();
    let mut statement =
        connection.prepare("SELECT budget_id, category, amount_centavos FROM planned_expenses")?;
    let mut rows = statement.query([])?;
    while let Some(row) = rows.next()? {
        by_budget
            .entry(row.get("budget_id")?)
            .or_default()
            .push(PlannedExpense {
                category: read_category(row, EntryType::Expense)?,
                amount_centavos: row.get("amount_centavos")?,
            });
    }
    for planned_expenses in by_budget.values_mut() {
        planned_expenses.sort_by_key(|planned| planned.category.find_expense_position());
    }
    Ok(by_budget)
}

/// Transfers and balance adjustments never count in a budget, so they are left out.
fn read_day_sums(connection: &Connection) -> Result<Vec<DaySum>, rusqlite::Error> {
    connection
        .prepare(
            "SELECT substr(occurred_at, 1, 10) AS day, entry_type, category,
                    SUM(amount_centavos) AS centavos
             FROM entries
             WHERE entry_type IN ('income', 'expense')
             GROUP BY day, entry_type, category",
        )?
        .query_map([], |row| {
            let entry_type = read_known_text(row, "entry_type", EntryType::from_key)?;
            let category = read_category(row, entry_type)?;
            Ok(DaySum {
                day: read_date(row, "day")?,
                kind: match entry_type {
                    EntryType::Income => EntryKind::Income { category },
                    _ => EntryKind::Expense { category },
                },
                centavos: row.get("centavos")?,
            })
        })?
        .collect()
}

fn read_category(row: &Row<'_>, entry_type: EntryType) -> Result<Category, rusqlite::Error> {
    read_known_text(row, "category", |key| entry_type.find_category(key))
}

fn write_date(date: NaiveDate) -> String {
    date.format(DATE_FORMAT).to_string()
}

fn read_date(row: &Row<'_>, column: &str) -> Result<NaiveDate, rusqlite::Error> {
    read_known_text(row, column, |text| {
        NaiveDate::parse_from_str(text, DATE_FORMAT).ok()
    })
}
