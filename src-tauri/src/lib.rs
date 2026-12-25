use std::path::PathBuf;

use tauri::{Builder, Manager, RunEvent, Runtime};

use crate::database::{Database, choose_data_folder};
use crate::look::{NewestSaved, read_mode_early};
use crate::window::open_window;

pub mod accounts;
pub mod budgets;
mod commands;
pub mod database;
mod dates;
pub mod entries;
pub mod error;
pub mod loans;
pub mod look;
mod names;
mod numbers;
mod pesos;
mod window;

/// Only builds that are never released can keep entries in another folder.
const IS_DATA_FOLDER_OVERRIDE_ALLOWED: bool = cfg!(any(debug_assertions, feature = "e2e"));

pub fn run() -> Result<(), tauri::Error> {
    let builder = register_commands(tauri::Builder::default());

    #[cfg(feature = "e2e")]
    let builder = builder.plugin(tauri_plugin_wdio_webdriver::init());

    // The window opens here and not by itself, because it needs the saved mode from the first moment
    let builder = builder.setup(|app| {
        let mode = read_mode_early(&app.state::<Database>());
        open_window(app, mode)?;
        Ok(())
    });

    let app = builder.build(tauri::generate_context!())?;
    let data_folder = choose_data_folder(
        app.path().app_data_dir()?,
        std::env::var_os("POCKET_DATA_DIR").map(PathBuf::from),
        IS_DATA_FOLDER_OVERRIDE_ALLOWED,
    );
    app.manage(Database::new(&data_folder));
    app.run(|app, event| {
        if let RunEvent::Exit = event {
            app.state::<Database>().wait_until_unused();
        }
    });
    Ok(())
}

/// Lets the frontend call every command. The app must also manage a [`Database`].
pub fn register_commands<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder
        .manage(NewestSaved::default())
        .invoke_handler(tauri::generate_handler![
            commands::get_look,
            commands::set_look,
            commands::set_window_mode,
            commands::list_categories,
            commands::get_overview,
            commands::create_account,
            commands::update_account,
            commands::delete_account,
            commands::create_entry,
            commands::update_entry,
            commands::delete_entry,
            commands::create_loan,
            commands::update_loan,
            commands::rename_loan,
            commands::delete_loan,
            commands::preview_loan,
            commands::create_payment,
            commands::delete_payment,
            commands::create_budget,
            commands::update_budget,
            commands::delete_budget,
            commands::preview_budget,
            commands::list_due_loans,
        ])
}
