//! The commands the frontend can call, described in contracts/tauri-commands.md.

use chrono::Local;
use tauri::State;

use crate::accounts::model::{Account, AccountEdit, AccountInput};
use crate::accounts::repository as accounts;
use crate::accounts::validation::{validate_account_edit, validate_account_input};
use crate::budgets::model::{Budget, BudgetInput, BudgetPreview};
use crate::budgets::repository as budgets;
use crate::budgets::validation::{preview_budget_input, validate_budget_input};
use crate::database::Database;
use crate::entries::model::{Categories, Entry, EntryInput};
use crate::entries::repository::{self as entries, Overview};
use crate::entries::validation::validate_entry_input;
use crate::error::CommandError;

#[tauri::command]
pub fn list_categories() -> Categories {
    Categories::list_all()
}

#[tauri::command(async)]
pub fn get_overview(database: State<'_, Database>, limit: u32) -> Result<Overview, CommandError> {
    database.with_connection(|connection| {
        entries::read_overview(connection, limit, Local::now().date_naive())
    })
}

#[tauri::command(async)]
pub fn create_account(
    database: State<'_, Database>,
    input: AccountInput,
) -> Result<Account, CommandError> {
    database.with_connection(|connection| {
        accounts::insert_account(connection, |saved_accounts| {
            validate_account_input(&input, saved_accounts)
        })
    })
}

#[tauri::command(async)]
pub fn update_account(
    database: State<'_, Database>,
    id: i64,
    input: AccountEdit,
) -> Result<Account, CommandError> {
    database.with_connection(|connection| {
        let now = Local::now().naive_local();
        accounts::update_account(connection, id, now, |saved_accounts| {
            validate_account_edit(&input, saved_accounts, id)
        })
    })
}

#[tauri::command(async)]
pub fn delete_account(database: State<'_, Database>, id: i64) -> Result<(), CommandError> {
    database.with_connection(|connection| accounts::delete_account(connection, id))
}

#[tauri::command(async)]
pub fn create_entry(
    database: State<'_, Database>,
    input: EntryInput,
) -> Result<Entry, CommandError> {
    database.with_connection(|connection| {
        entries::insert_entry(connection, |accounts| {
            validate_entry_input(&input, accounts, None, Local::now().naive_local())
        })
    })
}

#[tauri::command(async)]
pub fn update_entry(
    database: State<'_, Database>,
    id: i64,
    input: EntryInput,
) -> Result<Entry, CommandError> {
    database.with_connection(|connection| {
        entries::update_entry(connection, id, |stored, accounts| {
            let now = Local::now().naive_local();
            validate_entry_input(&input, accounts, Some(&stored.details), now)
        })
    })
}

#[tauri::command(async)]
pub fn delete_entry(database: State<'_, Database>, id: i64) -> Result<(), CommandError> {
    database.with_connection(|connection| entries::delete_entry(connection, id))
}

#[tauri::command(async)]
pub fn create_budget(
    database: State<'_, Database>,
    input: BudgetInput,
) -> Result<Budget, CommandError> {
    let details = validate_budget_input(&input)?;
    database.with_connection(|connection| {
        budgets::insert_budget(connection, &details, Local::now().date_naive())
    })
}

#[tauri::command(async)]
pub fn update_budget(
    database: State<'_, Database>,
    id: i64,
    input: BudgetInput,
) -> Result<Budget, CommandError> {
    let details = validate_budget_input(&input)?;
    database.with_connection(|connection| {
        budgets::update_budget(connection, id, &details, Local::now().date_naive())
    })
}

#[tauri::command(async)]
pub fn delete_budget(database: State<'_, Database>, id: i64) -> Result<(), CommandError> {
    database.with_connection(|connection| budgets::delete_budget(connection, id))
}

/// Says what the form shows about its values while they are typed. It never needs the database.
#[tauri::command]
pub fn preview_budget(input: BudgetInput) -> BudgetPreview {
    preview_budget_input(&input)
}
