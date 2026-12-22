//! The commands the frontend can call, described in contracts/tauri-commands.md.

use chrono::Local;
use tauri::State;

use crate::database::Database;
use crate::entries::model::{Categories, Entry, EntryInput};
use crate::entries::repository::{self, Overview};
use crate::entries::validation::validate_entry_input;
use crate::error::CommandError;

#[tauri::command]
pub fn list_categories() -> Categories {
    Categories::list_all()
}

#[tauri::command(async)]
pub fn get_overview(database: State<'_, Database>, limit: u32) -> Result<Overview, CommandError> {
    database.with_connection(|connection| repository::read_overview(connection, limit))
}

#[tauri::command(async)]
pub fn create_entry(
    database: State<'_, Database>,
    input: EntryInput,
) -> Result<Entry, CommandError> {
    let details = validate_entry_input(&input, None, Local::now().naive_local())?;
    database.with_connection(|connection| repository::insert_entry(connection, details))
}

#[tauri::command(async)]
pub fn update_entry(
    database: State<'_, Database>,
    id: i64,
    input: EntryInput,
) -> Result<Entry, CommandError> {
    database.with_connection(|connection| {
        repository::update_entry(connection, id, |stored| {
            let stored_occurred_at = Some(stored.details.occurred_at);
            validate_entry_input(&input, stored_occurred_at, Local::now().naive_local())
        })
    })
}

#[tauri::command(async)]
pub fn delete_entry(database: State<'_, Database>, id: i64) -> Result<(), CommandError> {
    database.with_connection(|connection| repository::delete_entry(connection, id))
}
