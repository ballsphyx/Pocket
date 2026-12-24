use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use rusqlite::types::FromSqlError;
use rusqlite::{Connection, Row};
use rusqlite_migration::{M, Migrations};

use crate::error::CommandError;

const FILE_NAME: &str = "pocket.db";

/// The schema's history. Add to the end, and never change a step that has been released.
const MIGRATION_STEPS: &[M<'_>] = &[
    M::up(
        "CREATE TABLE entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL CHECK (entry_type IN ('income', 'expense')),
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        category TEXT NOT NULL,
        note TEXT,
        occurred_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);",
    ),
    // Accounts and transfers. Entries from before go into an account named "Cash". SQLite cannot add
    // these rules to an existing table, so the entries move to a new one, which also takes over the
    // counter that keeps an ID from being used again
    M::up(
        "CREATE TABLE accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        name_key TEXT NOT NULL UNIQUE,
        account_type TEXT NOT NULL CHECK (account_type IN ('cash', 'eWallet', 'bank'))
    ) STRICT;
    INSERT INTO accounts (name, name_key, account_type)
        SELECT 'Cash', 'cash', 'cash' WHERE EXISTS (SELECT 1 FROM entries);

    CREATE TABLE new_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL CHECK (entry_type IN ('income', 'expense', 'transfer')),
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        account_id INTEGER NOT NULL REFERENCES accounts (id),
        to_account_id INTEGER REFERENCES accounts (id),
        category TEXT,
        note TEXT,
        occurred_at TEXT NOT NULL,
        CHECK (
            CASE entry_type
                WHEN 'transfer' THEN
                    to_account_id IS NOT NULL AND to_account_id <> account_id AND category IS NULL
                ELSE to_account_id IS NULL AND category IS NOT NULL
            END
        )
    ) STRICT;
    INSERT INTO new_entries
        (id, entry_type, amount_centavos, account_id, category, note, occurred_at)
        SELECT entries.id, entry_type, amount_centavos, accounts.id, category, note, occurred_at
        FROM entries CROSS JOIN accounts;

    DELETE FROM sqlite_sequence WHERE name = 'new_entries';
    INSERT INTO sqlite_sequence (name, seq)
        SELECT 'new_entries', seq FROM sqlite_sequence WHERE name = 'entries';
    DROP TABLE entries;
    ALTER TABLE new_entries RENAME TO entries;
    CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);",
    ),
    // Balance adjustments, which have a difference of either sign and nothing else. The entries move to a
    // new table again, for the same reason as before
    M::up(
        "CREATE TABLE new_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL
            CHECK (entry_type IN ('income', 'expense', 'transfer', 'adjustment')),
        amount_centavos INTEGER NOT NULL,
        account_id INTEGER NOT NULL REFERENCES accounts (id),
        to_account_id INTEGER REFERENCES accounts (id),
        category TEXT,
        note TEXT,
        occurred_at TEXT NOT NULL,
        CHECK (
            CASE entry_type
                WHEN 'adjustment' THEN amount_centavos <> 0
                ELSE amount_centavos BETWEEN 1 AND 99999999999
            END
        ),
        CHECK (
            CASE entry_type
                WHEN 'transfer' THEN
                    to_account_id IS NOT NULL AND to_account_id <> account_id AND category IS NULL
                WHEN 'adjustment' THEN
                    to_account_id IS NULL AND category IS NULL AND note IS NULL
                ELSE to_account_id IS NULL AND category IS NOT NULL
            END
        )
    ) STRICT;
    INSERT INTO new_entries
        (id, entry_type, amount_centavos, account_id, to_account_id, category, note, occurred_at)
        SELECT id, entry_type, amount_centavos, account_id, to_account_id, category, note, occurred_at
        FROM entries;

    DELETE FROM sqlite_sequence WHERE name = 'new_entries';
    INSERT INTO sqlite_sequence (name, seq)
        SELECT 'new_entries', seq FROM sqlite_sequence WHERE name = 'entries';
    DROP TABLE entries;
    ALTER TABLE new_entries RENAME TO entries;
    CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);",
    ),
    // Budgets. An entry has no link to one, because it counts in every budget that includes its day
    M::up(
        "CREATE TABLE budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL CHECK (start_date >= '1900-01-01'),
        end_date TEXT NOT NULL CHECK (end_date <= '9999-12-31'),
        expected_income_centavos INTEGER NOT NULL
            CHECK (expected_income_centavos BETWEEN 1 AND 99999999999),
        CHECK (start_date <= end_date)
    ) STRICT;

    CREATE TABLE planned_expenses (
        budget_id INTEGER NOT NULL REFERENCES budgets (id) ON DELETE CASCADE,
        category TEXT NOT NULL,
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        PRIMARY KEY (budget_id, category)
    ) STRICT, WITHOUT ROWID;",
    ),
];
const MIGRATIONS: Migrations<'_> = Migrations::from_slice(MIGRATION_STEPS);

/// The database with everything the user has saved, opened when it is first needed.
pub struct Database {
    file: PathBuf,
    connection: Mutex<Option<Connection>>,
}

impl Database {
    pub fn new(data_folder: &Path) -> Self {
        Self {
            file: data_folder.join(FILE_NAME),
            connection: Mutex::new(None),
        }
    }

    /// Runs `action` with the only connection. If the database could not be opened before, this
    /// tries again.
    pub fn with_connection<T>(
        &self,
        action: impl FnOnce(&mut Connection) -> Result<T, CommandError>,
    ) -> Result<T, CommandError> {
        // A panic elsewhere cannot leave a change half applied, because dropping its transaction
        // rolls it back. The connection is therefore still safe to use.
        let mut connection = self
            .connection
            .lock()
            .unwrap_or_else(PoisonError::into_inner);

        match &mut *connection {
            Some(connection) => action(connection),
            not_open => action(not_open.insert(open_database(&self.file)?)),
        }
    }
}

/// Opens the file, creating it if needed. A file that is damaged, or that a newer version of the
/// app has changed, gives an error and is left as it was.
fn open_database(file: &Path) -> Result<Connection, CommandError> {
    let cannot_open = || CommandError::Storage {
        message: "Your saved entries could not be opened. They have not been changed. \
                  Please try again."
            .to_owned(),
    };

    if let Some(folder) = file.parent() {
        fs::create_dir_all(folder).map_err(|_| cannot_open())?;
    }
    let mut connection = Connection::open(file).map_err(|_| cannot_open())?;
    if !is_intact(&connection).map_err(|_| cannot_open())? {
        return Err(cannot_open());
    }
    // Refuses entries without an account and the deletion of an account in use, and deletes the planned
    // expenses of a deleted budget
    connection
        .pragma_update(None, "foreign_keys", true)
        .map_err(|_| cannot_open())?;
    MIGRATIONS
        .to_latest(&mut connection)
        .map_err(|_| cannot_open())?;
    Ok(connection)
}

fn is_intact(connection: &Connection) -> Result<bool, rusqlite::Error> {
    connection.query_row("PRAGMA quick_check(1)", [], |row| {
        Ok(row.get_ref(0)?.as_str()? == "ok")
    })
}

/// Reads a text column, which must hold a value that `parse` knows.
pub(crate) fn read_known_text<T>(
    row: &Row<'_>,
    column: &str,
    parse: impl FnOnce(&str) -> Option<T>,
) -> Result<T, rusqlite::Error> {
    let text = row.get_ref(column)?.as_str()?;
    Ok(parse(text).ok_or(FromSqlError::InvalidType)?)
}

/// Picks the folder that holds the database. The override keeps tests away from real entries, so
/// it must not be allowed in a release build.
pub fn choose_data_folder(
    default_folder: PathBuf,
    override_folder: Option<PathBuf>,
    is_override_allowed: bool,
) -> PathBuf {
    match override_folder {
        Some(folder) if is_override_allowed => folder,
        _ => default_folder,
    }
}
