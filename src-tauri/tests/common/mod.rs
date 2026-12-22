//! Runs the real commands and database without a window.

// Each test file is built on its own and uses only some of these helpers
#![allow(dead_code)]

use std::path::Path;

use pocket_lib::database::Database;
use rusqlite::{Connection, params};
use serde_json::{Value, json};
use tauri::ipc::{CallbackFn, InvokeBody};
use tauri::test::{
    INVOKE_KEY, MockRuntime, get_ipc_response, mock_builder, mock_context, noop_assets,
};
use tauri::webview::InvokeRequest;
use tauri::{App, Manager, WebviewWindow, WebviewWindowBuilder};

pub struct TestApp {
    webview: WebviewWindow<MockRuntime>,
    // Commands stop working once the app is dropped
    _app: App<MockRuntime>,
}

impl TestApp {
    /// Opens the app. Doing this twice with the same folder is the same as restarting it.
    pub fn open(data_folder: &Path) -> Self {
        let app = pocket_lib::register_commands(mock_builder())
            .build(mock_context(noop_assets()))
            .unwrap();
        app.manage(Database::new(data_folder));
        let webview = WebviewWindowBuilder::new(&app, "main", Default::default())
            .build()
            .unwrap();
        Self { webview, _app: app }
    }

    /// Calls a command in the same way as the frontend.
    pub fn call(&self, command: &str, arguments: Value) -> Result<Value, Value> {
        let url = if cfg!(windows) {
            "http://tauri.localhost"
        } else {
            "tauri://localhost"
        };
        get_ipc_response(
            &self.webview,
            InvokeRequest {
                cmd: command.to_owned(),
                callback: CallbackFn(0),
                error: CallbackFn(1),
                url: url.parse().unwrap(),
                body: InvokeBody::Json(arguments),
                headers: Default::default(),
                invoke_key: INVOKE_KEY.to_owned(),
            },
        )
        .map(|response| response.deserialize().unwrap())
    }

    pub fn create_entry(&self, input: Value) -> Result<Value, Value> {
        self.call("create_entry", json!({ "input": input }))
    }

    pub fn update_entry(&self, id: &Value, input: Value) -> Result<Value, Value> {
        self.call("update_entry", json!({ "id": id, "input": input }))
    }

    pub fn delete_entry(&self, id: &Value) -> Result<Value, Value> {
        self.call("delete_entry", json!({ "id": id }))
    }

    pub fn get_overview(&self, limit: u32) -> Value {
        self.call("get_overview", json!({ "limit": limit }))
            .unwrap()
    }

    /// The value of one field of every listed entry, in order.
    pub fn list_entries(&self, limit: u32, field: &str) -> Vec<Value> {
        self.get_overview(limit)["entries"]
            .as_array()
            .unwrap()
            .iter()
            .map(|entry| entry[field].clone())
            .collect()
    }
}

/// The form's values for an expense of ₱12.50 in Food, with some of them replaced.
pub fn expense_input(replacements: Value) -> Value {
    let mut input = json!({
        "entryType": "expense",
        "amount": "12.50",
        "category": "food",
        "note": "",
        "date": "",
        "time": "",
    });
    for (field, value) in replacements.as_object().unwrap() {
        input[field] = value.clone();
    }
    input
}

/// Adds entries straight to the database, for dates or numbers that the form cannot produce quickly.
/// The app must have opened the database before.
pub fn insert_expenses(
    data_folder: &Path,
    amounts_and_dates: impl IntoIterator<Item = (i64, String)>,
) {
    let mut connection = Connection::open(data_folder.join("pocket.db")).unwrap();
    let transaction = connection.transaction().unwrap();
    for (amount_centavos, occurred_at) in amounts_and_dates {
        transaction
            .execute(
                "INSERT INTO entries (entry_type, amount_centavos, category, occurred_at)
                 VALUES ('expense', ?1, 'food', ?2)",
                params![amount_centavos, occurred_at],
            )
            .unwrap();
    }
    transaction.commit().unwrap();
}
