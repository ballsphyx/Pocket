//! The commands the frontend can call, described in contracts/tauri-commands.md.

use chrono::Local;
use tauri::{Runtime, State, WebviewWindow};

use crate::accounts::model::{Account, AccountEdit, AccountInput};
use crate::accounts::repository as accounts;
use crate::accounts::validation::{validate_account_edit, validate_account_input};
use crate::budgets::model::{Budget, BudgetInput, BudgetPreview};
use crate::budgets::owed_loans::DueLoan;
use crate::budgets::repository as budgets;
use crate::budgets::validation::{parse_range, preview_budget_input, validate_budget_input};
use crate::database::Database;
use crate::entries::model::{Categories, Entry, EntryInput};
use crate::entries::repository::{self as entries, Overview};
use crate::entries::validation::validate_entry_input;
use crate::error::CommandError;
use crate::loans::model::{Loan, LoanInput, LoanPreview, PaymentInput};
use crate::loans::repository as loans;
use crate::loans::validation::{
    preview_loan_input, validate_loan_input, validate_loan_name, validate_payment_input,
};
use crate::look::{self, Look, Mode, NewestSaved};
use crate::window::change_window_mode;

#[tauri::command(async)]
pub fn get_look(database: State<'_, Database>) -> Result<Look, CommandError> {
    database.with_connection(|connection| look::read_look(connection))
}

#[tauri::command(async)]
pub fn set_look(
    database: State<'_, Database>,
    newest: State<'_, NewestSaved>,
    look: Look,
    choice: u64,
) -> Result<(), CommandError> {
    database.with_connection(|connection| look::save_look(connection, &newest, look, choice))
}

/// Not `async`, so that several are done in the order in which they were asked for.
#[tauri::command]
pub fn set_window_mode<R: Runtime>(window: WebviewWindow<R>, mode: Mode) {
    // If the system refuses, the page still has the right colors, and nothing could be done about it
    change_window_mode(&window, mode).ok();
}

#[tauri::command]
pub fn list_categories() -> Categories {
    Categories::list_all()
}

#[tauri::command(async)]
pub fn get_overview(
    database: State<'_, Database>,
    limit: u32,
    loan_id: Option<i64>,
) -> Result<Overview, CommandError> {
    database.with_connection(|connection| {
        entries::read_overview(connection, limit, loan_id, Local::now().date_naive())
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
pub fn create_loan(database: State<'_, Database>, input: LoanInput) -> Result<Loan, CommandError> {
    database.with_connection(|connection| {
        let now = Local::now().naive_local();
        loans::insert_loan(connection, now, |accounts| {
            validate_loan_input(&input, None, accounts, now.date())
        })
    })
}

/// Only for a loan without payments.
#[tauri::command(async)]
pub fn update_loan(
    database: State<'_, Database>,
    id: i64,
    input: LoanInput,
) -> Result<Loan, CommandError> {
    database.with_connection(|connection| {
        let now = Local::now().naive_local();
        loans::update_loan(connection, id, now, |stored, accounts| {
            validate_loan_input(&input, Some(stored), accounts, now.date())
        })
    })
}

#[tauri::command(async)]
pub fn rename_loan(
    database: State<'_, Database>,
    id: i64,
    name: String,
) -> Result<Loan, CommandError> {
    let name = validate_loan_name(&name)?;
    database.with_connection(|connection| {
        loans::rename_loan(connection, id, &name, Local::now().date_naive())
    })
}

#[tauri::command(async)]
pub fn delete_loan(database: State<'_, Database>, id: i64) -> Result<(), CommandError> {
    database.with_connection(|connection| loans::delete_loan(connection, id))
}

/// Says what the form shows about its values while they are typed. It never needs the database.
#[tauri::command]
pub fn preview_loan(input: LoanInput) -> LoanPreview {
    preview_loan_input(&input)
}

#[tauri::command(async)]
pub fn create_payment(
    database: State<'_, Database>,
    loan_id: i64,
    input: PaymentInput,
) -> Result<Entry, CommandError> {
    database.with_connection(|connection| {
        loans::insert_payment(connection, loan_id, |loan, accounts| {
            validate_payment_input(&input, loan, accounts, Local::now().naive_local())
        })
    })
}

#[tauri::command(async)]
pub fn delete_payment(database: State<'_, Database>, id: i64) -> Result<(), CommandError> {
    database.with_connection(|connection| loans::delete_payment(connection, id))
}

#[tauri::command(async)]
pub fn create_budget(
    database: State<'_, Database>,
    input: BudgetInput,
) -> Result<Budget, CommandError> {
    database.with_connection(|connection| {
        budgets::insert_budget(connection, Local::now().date_naive(), |loans, planned| {
            validate_budget_input(&input, loans, planned)
        })
    })
}

#[tauri::command(async)]
pub fn update_budget(
    database: State<'_, Database>,
    id: i64,
    input: BudgetInput,
) -> Result<Budget, CommandError> {
    database.with_connection(|connection| {
        budgets::update_budget(
            connection,
            id,
            Local::now().date_naive(),
            |loans, planned| validate_budget_input(&input, loans, planned),
        )
    })
}

#[tauri::command(async)]
pub fn delete_budget(database: State<'_, Database>, id: i64) -> Result<(), CommandError> {
    database.with_connection(|connection| budgets::delete_budget(connection, id))
}

/// What the budget form fills in for dates that the user chose. Nothing while they are not valid or in order.
#[tauri::command(async)]
pub fn list_due_loans(
    database: State<'_, Database>,
    start_date: String,
    end_date: String,
) -> Result<Vec<DueLoan>, CommandError> {
    match parse_range(&start_date, &end_date) {
        Some(range) => {
            database.with_connection(|connection| budgets::list_due_loans(connection, range))
        }
        None => Ok(Vec::new()),
    }
}

/// Says what the form shows about its values while they are typed. It never needs the database.
#[tauri::command]
pub fn preview_budget(input: BudgetInput) -> BudgetPreview {
    preview_budget_input(&input)
}
