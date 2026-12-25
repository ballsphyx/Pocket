use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError, RwLock};
use std::time::Duration;

use rusqlite::types::FromSqlError;
use rusqlite::{Connection, OpenFlags, Row};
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
    // Loans, and the entries for the money that moved because of them. The entries move to a new table for the
    // same reason as before. A planned loan stays when its loan is deleted, so it has no reference to it
    M::up(
        "CREATE TABLE loans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL CHECK (kind IN ('installment', 'borrowed', 'lent')),
        name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 50),
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        account_id INTEGER REFERENCES accounts (id),
        loan_date TEXT CHECK (loan_date BETWEEN '1900-01-01' AND '9999-12-31'),
        payment_count INTEGER CHECK (payment_count BETWEEN 1 AND 3650),
        paid_before_count INTEGER NOT NULL,
        next_due_date TEXT CHECK (next_due_date BETWEEN '1900-01-01' AND '9999-12-31'),
        payment_interval TEXT
            CHECK (payment_interval IN ('daily', 'weekly', 'monthly', 'yearly')),
        CHECK ((payment_count IS NULL) = (payment_interval IS NULL)),
        CHECK (
            CASE kind
                WHEN 'installment' THEN
                    account_id IS NULL AND loan_date IS NULL
                    AND payment_count IS NOT NULL AND next_due_date IS NOT NULL
                    AND paid_before_count BETWEEN 0 AND payment_count - 1
                ELSE
                    account_id IS NOT NULL AND loan_date IS NOT NULL
                    AND next_due_date IS NULL AND paid_before_count = 0
                    AND (kind = 'borrowed' OR payment_count IS NULL)
            END
        )
    ) STRICT;

    CREATE TABLE planned_loans (
        budget_id INTEGER NOT NULL REFERENCES budgets (id) ON DELETE CASCADE,
        loan_id INTEGER NOT NULL,
        deleted_loan_label TEXT,
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
        PRIMARY KEY (budget_id, loan_id)
    ) STRICT, WITHOUT ROWID;

    CREATE TABLE new_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entry_type TEXT NOT NULL CHECK (
            entry_type IN (
                'income', 'expense', 'transfer', 'adjustment',
                'borrowing', 'lending', 'payment', 'repayment'
            )
        ),
        amount_centavos INTEGER NOT NULL,
        account_id INTEGER NOT NULL REFERENCES accounts (id),
        to_account_id INTEGER REFERENCES accounts (id),
        category TEXT,
        note TEXT,
        occurred_at TEXT NOT NULL,
        loan_id INTEGER REFERENCES loans (id) ON DELETE CASCADE,
        CHECK (
            CASE entry_type
                WHEN 'adjustment' THEN amount_centavos <> 0
                ELSE amount_centavos BETWEEN 1 AND 99999999999
            END
        ),
        CHECK (
            CASE
                WHEN entry_type = 'transfer' THEN
                    to_account_id IS NOT NULL AND to_account_id <> account_id AND category IS NULL
                    AND loan_id IS NULL
                WHEN entry_type = 'adjustment' THEN
                    to_account_id IS NULL AND category IS NULL AND note IS NULL AND loan_id IS NULL
                WHEN entry_type IN ('borrowing', 'lending', 'payment', 'repayment') THEN
                    to_account_id IS NULL AND category IS NULL AND note IS NULL
                    AND loan_id IS NOT NULL
                ELSE to_account_id IS NULL AND category IS NOT NULL AND loan_id IS NULL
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
    CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);
    CREATE INDEX entries_of_loans ON entries (loan_id) WHERE loan_id IS NOT NULL;
    CREATE UNIQUE INDEX one_origin_of_each_loan ON entries (loan_id)
        WHERE entry_type IN ('borrowing', 'lending');",
    ),
    // What the user chose for the whole app, in at most one row
    M::up(
        "CREATE TABLE preferences (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        theme TEXT NOT NULL CHECK (theme IN ('standard', 'sakura'))
    ) STRICT;",
    ),
    // Everyone had the dark mode before
    M::up(
        "ALTER TABLE preferences ADD COLUMN
        mode TEXT NOT NULL DEFAULT 'dark' CHECK (mode IN ('dark', 'light'));",
    ),
];
const MIGRATIONS: Migrations<'_> = Migrations::from_slice(MIGRATION_STEPS);

/// The database with everything the user has saved, opened when it is first needed.
pub struct Database {
    file: PathBuf,
    connection: Mutex<Option<Connection>>,
    /// Read-locked by everything that uses the connection, also while it waits for that.
    users: RwLock<()>,
}

impl Database {
    pub fn new(data_folder: &Path) -> Self {
        Self {
            file: data_folder.join(FILE_NAME),
            connection: Mutex::new(None),
            users: RwLock::new(()),
        }
    }

    /// Waits for everything that already uses the connection or waits for it. Before the app closes, this keeps
    /// the last change from being lost when it is still behind others.
    pub fn wait_until_unused(&self) {
        drop(self.users.write().unwrap_or_else(PoisonError::into_inner));
    }

    /// Reads something before the database is opened, from the file as it is. This never creates or changes the
    /// file and never waits for it, so any error only means that the value is not known yet.
    pub(crate) fn read_early<T>(
        &self,
        read: impl FnOnce(&Connection) -> Result<T, rusqlite::Error>,
    ) -> Result<T, rusqlite::Error> {
        let connection = Connection::open_with_flags(&self.file, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        connection.busy_timeout(Duration::ZERO)?;
        read(&connection)
    }

    /// Runs `action` with the only connection. If the database could not be opened before, this
    /// tries again.
    pub fn with_connection<T>(
        &self,
        action: impl FnOnce(&mut Connection) -> Result<T, CommandError>,
    ) -> Result<T, CommandError> {
        let _user = self.users.read().unwrap_or_else(PoisonError::into_inner);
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
    // expenses of a deleted budget and the entries of a deleted loan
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
