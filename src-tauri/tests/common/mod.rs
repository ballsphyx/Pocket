//! Runs the real commands and database without a window.

// Each test file is built on its own and uses only some of these helpers
#![allow(dead_code)]

use std::path::Path;
use std::process::Command;

use pocket_lib::database::Database;
use rusqlite::{Connection, params};
use serde_json::{Value, json};
use tauri::ipc::{CallbackFn, InvokeBody};
use tauri::test::{
    INVOKE_KEY, MockRuntime, get_ipc_response, mock_builder, mock_context, noop_assets,
};
use tauri::webview::InvokeRequest;
use tauri::{App, Manager, WebviewWindow, WebviewWindowBuilder};

/// The ID of the account that `TestApp::open_with_account` adds.
pub const ACCOUNT_ID: i64 = 1;

/// What the account that `TestApp::open_with_money` adds starts with.
pub const OPENING_CENTAVOS: i64 = 100_000;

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

    /// Opens the app with one account, which `expense_input` and `insert_expenses` use.
    pub fn open_with_account(data_folder: &Path) -> Self {
        let app = Self::open(data_folder);
        // The app creates its database the first time it reads it
        app.get_overview(1);
        assert_eq!(insert_account(data_folder, "Wallet", "cash"), ACCOUNT_ID);
        app
    }

    /// The same, with ₱1,000.00 of income in the account, so that expenses can be logged. That is an entry
    /// too, and always the oldest.
    pub fn open_with_money(data_folder: &Path) -> Self {
        let app = Self::open_with_account(data_folder);
        insert_income(data_folder, ACCOUNT_ID, OPENING_CENTAVOS);
        app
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

    pub fn create_account(&self, name: &str, account_type: &str) -> Result<Value, Value> {
        let input = json!({ "name": name, "accountType": account_type });
        self.call("create_account", json!({ "input": input }))
    }

    /// Changes the name and type, and leaves the balance as it is.
    pub fn update_account(
        &self,
        id: &Value,
        name: &str,
        account_type: &str,
    ) -> Result<Value, Value> {
        let accounts = self.get_overview(1)["accounts"].clone();
        let shown_balance_centavos = accounts
            .as_array()
            .unwrap()
            .iter()
            .find(|account| account["id"] == *id)
            .map_or(0, |account| account["balanceCentavos"].as_i64().unwrap());
        self.edit_account(
            id,
            name,
            account_type,
            &write_balance(shown_balance_centavos),
            shown_balance_centavos,
        )
    }

    /// Saves the form for a saved account, which opened with `shown_balance_centavos`.
    pub fn edit_account(
        &self,
        id: &Value,
        name: &str,
        account_type: &str,
        balance: &str,
        shown_balance_centavos: i64,
    ) -> Result<Value, Value> {
        let input = json!({
            "name": name,
            "accountType": account_type,
            "balance": balance,
            "shownBalanceCentavos": shown_balance_centavos,
        });
        self.call("update_account", json!({ "id": id, "input": input }))
    }

    pub fn delete_account(&self, id: &Value) -> Result<Value, Value> {
        self.call("delete_account", json!({ "id": id }))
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

    pub fn create_budget(&self, input: Value) -> Result<Value, Value> {
        self.call("create_budget", json!({ "input": input }))
    }

    pub fn update_budget(&self, id: &Value, input: Value) -> Result<Value, Value> {
        self.call("update_budget", json!({ "id": id, "input": input }))
    }

    pub fn delete_budget(&self, id: &Value) -> Result<Value, Value> {
        self.call("delete_budget", json!({ "id": id }))
    }

    pub fn preview_budget(&self, input: Value) -> Result<Value, Value> {
        self.call("preview_budget", json!({ "input": input }))
    }

    pub fn get_overview(&self, limit: u32) -> Value {
        self.call("get_overview", json!({ "limit": limit }))
            .unwrap()
    }

    pub fn read_account_balance(&self, account_id: i64) -> i64 {
        let overview = self.get_overview(1);
        overview["accounts"]
            .as_array()
            .unwrap()
            .iter()
            .find(|account| account["id"] == account_id)
            .and_then(|account| account["balanceCentavos"].as_i64())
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

/// A balance as the form for a saved account shows it, without commas.
pub fn write_balance(centavos: i64) -> String {
    let sign = if centavos < 0 { "-" } else { "" };
    let centavos = centavos.abs();
    format!("{sign}{}.{:02}", centavos / 100, centavos % 100)
}

/// The form's values for an expense of ₱12.50 in Food, with some of them replaced.
pub fn expense_input(replacements: Value) -> Value {
    let mut input = json!({
        "entryType": "expense",
        "amount": "12.50",
        "category": "food",
        "accountId": ACCOUNT_ID,
        "note": "",
        "date": "",
        "time": "",
    });
    for (field, value) in replacements.as_object().unwrap() {
        input[field] = value.clone();
    }
    input
}

/// Adds an account straight to the database, and returns its ID. The app must have opened the database
/// before.
pub fn insert_account(data_folder: &Path, name: &str, account_type: &str) -> i64 {
    let connection = Connection::open(data_folder.join("pocket.db")).unwrap();
    connection
        .execute(
            "INSERT INTO accounts (name, name_key, account_type) VALUES (?1, ?2, ?3)",
            params![name, name.to_lowercase(), account_type],
        )
        .unwrap();
    connection.last_insert_rowid()
}

/// Adds income straight to the database, dated before every other entry, so that money can be taken from the
/// account.
pub fn insert_income(data_folder: &Path, account_id: i64, amount_centavos: i64) {
    Connection::open(data_folder.join("pocket.db"))
        .unwrap()
        .execute(
            "INSERT INTO entries (entry_type, amount_centavos, account_id, category, occurred_at)
             VALUES ('income', ?1, ?2, 'other', '1900-01-01T00:00')",
            params![amount_centavos, account_id],
        )
        .unwrap();
}

/// A small generator (xorshift64), so that a failing run can be repeated.
pub struct Random(pub u64);

impl Random {
    pub fn below(&mut self, limit: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % limit
    }

    pub fn pick<'a, T>(&mut self, values: &'a [T]) -> &'a T {
        &values[self.below(values.len() as u64) as usize]
    }
}

/// The form's values for a budget of ₱20,000.00 in December 2026, with some of them replaced.
pub fn budget_input(replacements: Value) -> Value {
    let mut input = json!({
        "name": "December",
        "startDate": "2026-12-01",
        "endDate": "2026-12-31",
        "expectedIncome": "20,000",
        "plannedExpenses": [
            { "category": "food", "amount": "6,000" },
            { "category": "transport", "amount": "2,000" },
        ],
    });
    for (field, value) in replacements.as_object().unwrap() {
        input[field] = value.clone();
    }
    input
}

/// Runs a test of the same file in a second process, and returns everything that it wrote.
pub fn read_output_of(test_name: &str) -> String {
    let output = Command::new(std::env::current_exe().unwrap())
        .args([test_name, "--exact", "--nocapture"])
        .output()
        .unwrap();
    let text = [output.stdout, output.stderr]
        .map(|bytes| String::from_utf8(bytes).unwrap())
        .concat();
    assert!(text.contains("1 passed"), "{text}");
    text
}

/// Adds a budget straight to the database, and returns its ID. `planned` has the centavos for each category.
pub fn insert_budget(
    data_folder: &Path,
    (start_date, end_date): (&str, &str),
    expected_income_centavos: i64,
    planned: &[(&str, i64)],
) -> i64 {
    let mut connection = Connection::open(data_folder.join("pocket.db")).unwrap();
    let transaction = connection.transaction().unwrap();
    transaction
        .execute(
            "INSERT INTO budgets (name, start_date, end_date, expected_income_centavos)
             VALUES ('December', ?1, ?2, ?3)",
            params![start_date, end_date, expected_income_centavos],
        )
        .unwrap();
    let id = transaction.last_insert_rowid();
    for (category, amount_centavos) in planned {
        transaction
            .execute(
                "INSERT INTO planned_expenses (budget_id, category, amount_centavos)
                 VALUES (?1, ?2, ?3)",
                params![id, category, amount_centavos],
            )
            .unwrap();
    }
    transaction.commit().unwrap();
    id
}

/// Adds a balance adjustment straight to the database, and returns its ID.
pub fn insert_adjustment(
    data_folder: &Path,
    account_id: i64,
    amount_centavos: i64,
    occurred_at: &str,
) -> i64 {
    let connection = Connection::open(data_folder.join("pocket.db")).unwrap();
    connection
        .execute(
            "INSERT INTO entries (entry_type, amount_centavos, account_id, occurred_at)
             VALUES ('adjustment', ?1, ?2, ?3)",
            params![amount_centavos, account_id, occurred_at],
        )
        .unwrap();
    connection.last_insert_rowid()
}

/// Adds entries straight to the database, for dates or numbers that the form cannot produce quickly.
/// They belong to the account that `TestApp::open_with_account` adds.
pub fn insert_expenses(
    data_folder: &Path,
    amounts_and_dates: impl IntoIterator<Item = (i64, String)>,
) {
    let mut connection = Connection::open(data_folder.join("pocket.db")).unwrap();
    let transaction = connection.transaction().unwrap();
    for (amount_centavos, occurred_at) in amounts_and_dates {
        transaction
            .execute(
                "INSERT INTO entries (entry_type, amount_centavos, account_id, category, occurred_at)
                 VALUES ('expense', ?1, ?2, 'food', ?3)",
                params![amount_centavos, ACCOUNT_ID, occurred_at],
            )
            .unwrap();
    }
    transaction.commit().unwrap();
}
