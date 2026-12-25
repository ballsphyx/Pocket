//! Reading and changing saved accounts.

use chrono::NaiveDateTime;
use rusqlite::{Connection, Row, TransactionBehavior, params};

use super::model::{
    Account, AccountChanges, AccountDetails, AccountType, AccountUses, describe_empty, describe_use,
};
use super::validation::make_name_key;
use crate::database::read_known_text;
use crate::entries::model::{EntryDetails, EntryKind};
use crate::entries::repository::add_entry;
use crate::error::CommandError;

/// Saves the account that `create` makes. It is given the accounts as they are at that moment.
pub fn insert_account(
    connection: &mut Connection,
    create: impl FnOnce(&[Account]) -> Result<AccountDetails, CommandError>,
) -> Result<Account, CommandError> {
    // Starting as a writer keeps the name from being taken before the account is saved
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let AccountDetails { name, account_type } = create(&read_accounts(&transaction)?)?;
    transaction.execute(
        "INSERT INTO accounts (name, name_key, account_type) VALUES (?1, ?2, ?3)",
        params![name, make_name_key(&name), account_type.key()],
    )?;
    let id = transaction.last_insert_rowid();
    transaction.commit()?;
    Ok(Account {
        id,
        name,
        account_type,
        balance_centavos: 0,
        in_use_message: None,
        empty_message: describe_empty(0),
    })
}

/// Changes a saved account to what `revise` makes. It is given all accounts as they are at that moment. A new
/// balance is recorded as an adjustment of the saved one, at the time `now`. An error leaves everything
/// unchanged.
pub fn update_account(
    connection: &mut Connection,
    id: i64,
    now: NaiveDateTime,
    revise: impl FnOnce(&[Account]) -> Result<AccountChanges, CommandError>,
) -> Result<Account, CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let accounts = read_accounts(&transaction)?;
    let saved_balance_centavos = accounts
        .iter()
        .find(|account| account.id == id)
        .ok_or_else(account_not_found)?
        .balance_centavos;
    let AccountChanges {
        details: AccountDetails { name, account_type },
        new_balance_centavos,
    } = revise(&accounts)?;
    transaction.execute(
        "UPDATE accounts SET name = ?2, name_key = ?3, account_type = ?4 WHERE id = ?1",
        params![id, name, make_name_key(&name), account_type.key()],
    )?;
    let difference = new_balance_centavos.map_or(0, |centavos| centavos - saved_balance_centavos);
    if difference != 0 {
        add_entry(
            &transaction,
            EntryDetails {
                kind: EntryKind::Adjustment,
                amount_centavos: difference,
                account_id: id,
                note: None,
                occurred_at: now,
            },
        )?;
    }
    let edited = read_account_by_id(&transaction, id)?;
    transaction.commit()?;
    Ok(edited)
}

/// Deletes an account that nothing uses. Whether that is so is checked again here, because what the user saw
/// can be out of date.
pub fn delete_account(connection: &mut Connection, id: i64) -> Result<(), CommandError> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if let Some(message) = read_account_by_id(&transaction, id)?.in_use_message {
        return Err(CommandError::InUse { message });
    }
    transaction.execute("DELETE FROM accounts WHERE id = ?1", [id])?;
    transaction.commit()?;
    Ok(())
}

fn read_account_by_id(connection: &Connection, id: i64) -> Result<Account, CommandError> {
    read_accounts(connection)?
        .into_iter()
        .find(|account| account.id == id)
        .ok_or_else(account_not_found)
}

fn account_not_found() -> CommandError {
    CommandError::NotFound {
        message: "This account no longer exists.".to_owned(),
    }
}

/// Reads every account in the order in which they were added, each with its balance and what uses it.
pub fn read_accounts(connection: &Connection) -> Result<Vec<Account>, rusqlite::Error> {
    connection
        .prepare(
            "WITH changes (account_id, centavos, entry_type) AS (
                 SELECT account_id,
                        CASE WHEN entry_type IN ('income', 'adjustment', 'borrowing', 'repayment')
                             THEN amount_centavos
                             ELSE -amount_centavos
                        END,
                        entry_type
                 FROM entries
                 UNION ALL
                 SELECT to_account_id, amount_centavos, entry_type
                 FROM entries
                 WHERE entry_type = 'transfer'
             )
             SELECT id, name, account_type,
                    COALESCE(SUM(centavos), 0) AS balance_centavos,
                    COUNT(*) FILTER (WHERE entry_type IN ('income', 'expense')) AS entry_count,
                    COUNT(*) FILTER (WHERE entry_type = 'transfer') AS transfer_count,
                    COUNT(*) FILTER (WHERE entry_type = 'adjustment') AS adjustment_count,
                    COUNT(*) FILTER (WHERE entry_type IN ('payment', 'repayment'))
                        AS loan_payment_count,
                    (SELECT COUNT(*) FROM loans WHERE loans.account_id = accounts.id)
                        AS loan_count
             FROM accounts LEFT JOIN changes ON changes.account_id = accounts.id
             GROUP BY id
             ORDER BY id",
        )?
        .query_map([], read_account)?
        .collect()
}

fn read_account(row: &Row<'_>) -> Result<Account, rusqlite::Error> {
    let name: String = row.get("name")?;
    let balance_centavos = row.get("balance_centavos")?;
    Ok(Account {
        id: row.get("id")?,
        account_type: read_known_text(row, "account_type", AccountType::from_key)?,
        balance_centavos,
        in_use_message: describe_use(
            &name,
            &AccountUses {
                entries: row.get("entry_count")?,
                transfers: row.get("transfer_count")?,
                adjustments: row.get("adjustment_count")?,
                loans: row.get("loan_count")?,
                loan_payments: row.get("loan_payment_count")?,
            },
        ),
        empty_message: describe_empty(balance_centavos),
        name,
    })
}
