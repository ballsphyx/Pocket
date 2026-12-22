use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use rusqlite::Connection;
use rusqlite_migration::{M, Migrations};

use crate::error::CommandError;

const FILE_NAME: &str = "pocket.db";

/// The schema's history. Add to the end, and never change a step that has been released.
const MIGRATION_STEPS: &[M<'_>] = &[M::up(
    "CREATE TABLE entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL CHECK (entry_type IN ('income', 'expense')),
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        category TEXT NOT NULL,
        note TEXT,
        occurred_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);",
)];
const MIGRATIONS: Migrations<'_> = Migrations::from_slice(MIGRATION_STEPS);

/// The saved entries' database, opened when it is first needed.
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
