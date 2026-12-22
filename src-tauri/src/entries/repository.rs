//! Reading and changing saved entries.

use chrono::NaiveDateTime;
use rusqlite::types::FromSqlError;
use rusqlite::{Connection, OptionalExtension, Row, TransactionBehavior, params};
use serde::Serialize;

use super::model::{Entry, EntryDetails, EntryType, OCCURRED_AT_FORMAT};
use crate::error::CommandError;

/// What the screen shows: the newest entries, whether there are more, and the balance of them all.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    pub entries: Vec<Entry>,
    pub has_more: bool,
    pub balance_centavos: i64,
}

pub fn insert_entry(connection: &Connection, details: EntryDetails) -> Result<Entry, CommandError> {
    connection.execute(
        "INSERT INTO entries (entry_type, amount_centavos, category, note, occurred_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            details.entry_type.key(),
            details.amount_centavos,
            details.category.key(),
            details.note,
            details.occurred_at.format(OCCURRED_AT_FORMAT).to_string(),
        ],
    )?;
    Ok(Entry {
        id: connection.last_insert_rowid(),
        details,
    })
}

/// Replaces a saved entry with what `revise` makes of it. An error leaves the entry unchanged.
pub fn update_entry(
    connection: &mut Connection,
    id: i64,
    revise: impl FnOnce(&Entry) -> Result<EntryDetails, CommandError>,
) -> Result<Entry, CommandError> {
    // Starting as a writer keeps the entry from changing between reading and replacing it
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let details = revise(&find_entry(&transaction, id)?)?;
    transaction.execute(
        "UPDATE entries
         SET entry_type = ?2, amount_centavos = ?3, category = ?4, note = ?5, occurred_at = ?6
         WHERE id = ?1",
        params![
            id,
            details.entry_type.key(),
            details.amount_centavos,
            details.category.key(),
            details.note,
            details.occurred_at.format(OCCURRED_AT_FORMAT).to_string(),
        ],
    )?;
    transaction.commit()?;
    Ok(Entry { id, details })
}

pub fn delete_entry(connection: &Connection, id: i64) -> Result<(), CommandError> {
    // A single statement is a transaction of its own
    match connection.execute("DELETE FROM entries WHERE id = ?1", [id])? {
        0 => Err(entry_not_found()),
        _ => Ok(()),
    }
}

fn find_entry(connection: &Connection, id: i64) -> Result<Entry, CommandError> {
    connection
        .query_row(
            "SELECT id, entry_type, amount_centavos, category, note, occurred_at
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
        message: "This entry no longer exists.".to_owned(),
    }
}

/// Reads the newest entries, up to `limit` of them, and the balance from the same point in time.
pub fn read_overview(connection: &mut Connection, limit: u32) -> Result<Overview, CommandError> {
    let transaction = connection.transaction()?;

    // One more than needed shows whether there are more, without counting them all
    let mut entries = read_newest_entries(&transaction, i64::from(limit) + 1)?;
    let has_more = entries.len() > limit as usize;
    entries.truncate(limit as usize);

    Ok(Overview {
        entries,
        has_more,
        balance_centavos: calculate_balance(&transaction)?,
    })
}

fn read_newest_entries(connection: &Connection, limit: i64) -> Result<Vec<Entry>, rusqlite::Error> {
    connection
        .prepare(
            "SELECT id, entry_type, amount_centavos, category, note, occurred_at
             FROM entries
             ORDER BY occurred_at DESC, id DESC
             LIMIT ?1",
        )?
        .query_map([limit], read_entry)?
        .collect()
}

/// All income minus all expenses, in whole centavos.
fn calculate_balance(connection: &Connection) -> Result<i64, rusqlite::Error> {
    connection.query_row(
        "SELECT COALESCE(
             SUM(CASE entry_type WHEN 'income' THEN amount_centavos ELSE -amount_centavos END),
             0
         )
         FROM entries",
        [],
        |row| row.get(0),
    )
}

fn read_entry(row: &Row<'_>) -> Result<Entry, rusqlite::Error> {
    let entry_type = read_known_text(row, "entry_type", EntryType::from_key)?;
    Ok(Entry {
        id: row.get("id")?,
        details: EntryDetails {
            entry_type,
            amount_centavos: row.get("amount_centavos")?,
            category: read_known_text(row, "category", |key| entry_type.find_category(key))?,
            note: row.get("note")?,
            occurred_at: read_known_text(row, "occurred_at", |text| {
                NaiveDateTime::parse_from_str(text, OCCURRED_AT_FORMAT).ok()
            })?,
        },
    })
}

/// Reads a text column, which must hold a value that `parse` knows.
fn read_known_text<T>(
    row: &Row<'_>,
    column: &str,
    parse: impl FnOnce(&str) -> Option<T>,
) -> Result<T, rusqlite::Error> {
    let text = row.get_ref(column)?.as_str()?;
    Ok(parse(text).ok_or(FromSqlError::InvalidType)?)
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::entries::model::Category;

    #[test]
    fn an_overview_matches_the_shared_example() {
        let overview = Overview {
            entries: vec![Entry {
                id: 7,
                details: EntryDetails {
                    entry_type: EntryType::Expense,
                    amount_centavos: 1250,
                    category: Category::Food,
                    note: None,
                    occurred_at: NaiveDateTime::parse_from_str(
                        "2026-12-23T18:30",
                        OCCURRED_AT_FORMAT,
                    )
                    .unwrap(),
                },
            }],
            has_more: true,
            balance_centavos: 198_750,
        };

        let expected: Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/overview.json")).unwrap();
        assert_eq!(json!(overview), expected);
    }
}
