//! Opening, creating, and protecting the database file.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use pocket_lib::database::{Database, choose_data_folder};
use pocket_lib::error::CommandError;
use rusqlite::Connection;
use tempfile::TempDir;

/// The values of `insert_values`, for an expense in the first of the two accounts.
const VALID_VALUES: &str = "'expense', 1250, 1, NULL, 'food', NULL, '2026-12-23T18:30'";
const VALID_TRANSFER: &str = "'transfer', 1250, 1, 2, NULL, NULL, '2026-12-23T18:30'";
const VALID_ADJUSTMENT: &str = "'adjustment', -1250, 1, NULL, NULL, NULL, '2026-12-23T18:30'";

fn database_file(folder: &Path) -> PathBuf {
    folder.join("pocket.db")
}

fn insert_values(connection: &Connection, values: &str) -> Result<usize, rusqlite::Error> {
    connection.execute(
        &format!(
            "INSERT INTO entries
                 (entry_type, amount_centavos, account_id, to_account_id, category, note, occurred_at)
             VALUES ({values})"
        ),
        [],
    )
}

/// Opens a database with two accounts, which have the IDs 1 and 2.
fn create_database_with_accounts(folder: &Path) -> Database {
    let database = Database::new(folder);
    database
        .with_connection(|connection| {
            insert_account(connection, "'Wallet', 'wallet', 'cash'")?;
            insert_account(connection, "'GCash', 'gcash', 'eWallet'")?;
            Ok(())
        })
        .unwrap();
    database
}

fn insert_account(connection: &Connection, values: &str) -> Result<usize, rusqlite::Error> {
    connection.execute(
        &format!("INSERT INTO accounts (name, name_key, account_type) VALUES ({values})"),
        [],
    )
}

fn count_entries(database: &Database) -> Result<i64, CommandError> {
    database.with_connection(|connection| {
        Ok(connection.query_row("SELECT COUNT(*) FROM entries", [], |row| row.get(0))?)
    })
}

#[test]
fn first_use_creates_the_schema() {
    let folder = TempDir::new().unwrap();
    let database = Database::new(&folder.path().join("not/created/yet"));

    assert_eq!(count_entries(&database).unwrap(), 0);
}

#[test]
fn the_file_is_not_touched_before_first_use() {
    let folder = TempDir::new().unwrap();

    let database = Database::new(folder.path());
    assert!(!database_file(folder.path()).exists());

    count_entries(&database).unwrap();
    assert!(database_file(folder.path()).exists());
}

#[test]
fn reopening_keeps_the_data() {
    let folder = TempDir::new().unwrap();
    let database = create_database_with_accounts(folder.path());
    database
        .with_connection(|connection| Ok(insert_values(connection, VALID_VALUES)?))
        .unwrap();
    drop(database);

    assert_eq!(count_entries(&Database::new(folder.path())).unwrap(), 1);
}

#[test]
fn the_table_accepts_the_smallest_and_largest_amounts() {
    let folder = TempDir::new().unwrap();
    let database = create_database_with_accounts(folder.path());

    for amount in ["1", "99999999999"] {
        let values = VALID_VALUES.replace("1250", amount);
        database
            .with_connection(|connection| Ok(insert_values(connection, &values)?))
            .unwrap();
    }
}

#[test]
fn the_table_accepts_balance_adjustments_of_any_size_in_both_directions() {
    let folder = TempDir::new().unwrap();
    let database = create_database_with_accounts(folder.path());

    for amount in ["1", "-1", "500000000000", "-500000000000"] {
        let values = VALID_ADJUSTMENT.replace("-1250", amount);
        database
            .with_connection(|connection| Ok(insert_values(connection, &values)?))
            .unwrap();
    }
}

#[test]
fn the_table_refuses_invalid_rows() {
    let folder = TempDir::new().unwrap();
    let database = create_database_with_accounts(folder.path());

    let invalid_rows = [
        (
            "no entry type",
            "NULL, 1250, 1, NULL, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "no amount",
            "'expense', NULL, 1, NULL, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "no category",
            "'expense', 1250, 1, NULL, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "income without a category",
            "'income', 1250, 1, NULL, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "no date and time",
            "'expense', 1250, 1, NULL, 'food', NULL, NULL",
        ),
        (
            "unknown entry type",
            "'loan', 1250, 1, NULL, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "zero",
            "'expense', 0, 1, NULL, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "negative",
            "'expense', -1, 1, NULL, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "too large",
            "'expense', 100000000000, 1, NULL, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "fraction of a centavo",
            "'expense', 12.5, 1, NULL, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "no account",
            "'expense', 1250, NULL, NULL, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "an account that does not exist",
            "'expense', 1250, 3, NULL, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "an expense with a second account",
            "'expense', 1250, 1, 2, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "income with a second account",
            "'income', 1250, 1, 2, 'salary', NULL, '2026-12-23T18:30'",
        ),
        (
            "a transfer without a second account",
            "'transfer', 1250, 1, NULL, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "a transfer to an account that does not exist",
            "'transfer', 1250, 1, 3, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "a transfer with the same account twice",
            "'transfer', 1250, 1, 1, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "a transfer with a category",
            "'transfer', 1250, 1, 2, 'food', NULL, '2026-12-23T18:30'",
        ),
        (
            "income of zero",
            "'income', 0, 1, NULL, 'salary', NULL, '2026-12-23T18:30'",
        ),
        (
            "a negative transfer",
            "'transfer', -1, 1, 2, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "a transfer that is too large",
            "'transfer', 100000000000, 1, 2, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "an adjustment of zero",
            "'adjustment', 0, 1, NULL, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "an adjustment without an amount",
            "'adjustment', NULL, 1, NULL, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "an adjustment without an account",
            "'adjustment', 1250, NULL, NULL, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "an adjustment of an account that does not exist",
            "'adjustment', 1250, 3, NULL, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "an adjustment with a second account",
            "'adjustment', 1250, 1, 2, NULL, NULL, '2026-12-23T18:30'",
        ),
        (
            "an adjustment with a category",
            "'adjustment', 1250, 1, NULL, 'other', NULL, '2026-12-23T18:30'",
        ),
        (
            "an adjustment with a note",
            "'adjustment', 1250, 1, NULL, NULL, 'Lost', '2026-12-23T18:30'",
        ),
    ];
    for (reason, values) in invalid_rows {
        let is_refused = database
            .with_connection(|connection| Ok(insert_values(connection, values).is_err()))
            .unwrap();
        assert!(is_refused, "accepted a row with {reason}");
    }
    assert_eq!(count_entries(&database).unwrap(), 0);
}

#[test]
fn the_table_refuses_invalid_accounts() {
    let folder = TempDir::new().unwrap();
    let database = create_database_with_accounts(folder.path());

    for (reason, values) in [
        ("a name that is taken", "'GCASH', 'gcash', 'cash'"),
        ("an unknown type", "'Visa', 'visa', 'creditCard'"),
        ("no name", "NULL, 'visa', 'bank'"),
        ("no type", "'Visa', 'visa', NULL"),
    ] {
        let is_refused = database
            .with_connection(|connection| Ok(insert_account(connection, values).is_err()))
            .unwrap();
        assert!(is_refused, "accepted an account with {reason}");
    }
}

#[test]
fn an_account_in_use_cannot_be_deleted() {
    let folder = TempDir::new().unwrap();
    let database = create_database_with_accounts(folder.path());

    database
        .with_connection(|connection| {
            insert_values(connection, VALID_TRANSFER)?;
            for id in [1, 2] {
                let deletion = connection.execute("DELETE FROM accounts WHERE id = ?1", [id]);
                assert!(deletion.is_err(), "deleted account {id}");
            }
            connection.execute("DELETE FROM entries", [])?;
            for id in [1, 2] {
                connection.execute("DELETE FROM accounts WHERE id = ?1", [id])?;
            }
            Ok(())
        })
        .unwrap();
}

const VALID_BUDGET: &str = "'December', '2026-12-01', '2026-12-31', 2000000";
const VALID_PLANNED_EXPENSE: &str = "1, 'food', 600000";

fn insert_budget(connection: &Connection, values: &str) -> Result<usize, rusqlite::Error> {
    connection.execute(
        &format!(
            "INSERT INTO budgets (name, start_date, end_date, expected_income_centavos)
             VALUES ({values})"
        ),
        [],
    )
}

fn insert_planned_expense(connection: &Connection, values: &str) -> Result<usize, rusqlite::Error> {
    connection.execute(
        &format!(
            "INSERT INTO planned_expenses (budget_id, category, amount_centavos) VALUES ({values})"
        ),
        [],
    )
}

fn count_rows(connection: &Connection, table: &str) -> i64 {
    connection
        .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
            row.get(0)
        })
        .unwrap()
}

#[test]
fn the_tables_accept_the_lowest_and_highest_values_of_a_budget() {
    let folder = TempDir::new().unwrap();

    Database::new(folder.path())
        .with_connection(|connection| {
            for values in [
                VALID_BUDGET,
                // The same once more
                VALID_BUDGET,
                "'Everything', '1900-01-01', '9999-12-31', 99999999999",
                "'One day', '2026-12-24', '2026-12-24', 1",
            ] {
                insert_budget(connection, values)?;
            }
            for values in [
                "1, 'food', 1",
                "1, 'other', 99999999999",
                // The same category in another budget
                "2, 'food', 1",
            ] {
                insert_planned_expense(connection, values)?;
            }
            Ok(())
        })
        .unwrap();
}

#[test]
fn the_tables_refuse_invalid_budgets() {
    let folder = TempDir::new().unwrap();

    Database::new(folder.path())
        .with_connection(|connection| {
            for (reason, values) in [
                ("no name", "NULL, '2026-12-01', '2026-12-31', 1"),
                ("no first day", "'December', NULL, '2026-12-31', 1"),
                ("no last day", "'December', '2026-12-01', NULL, 1"),
                ("no income", "'December', '2026-12-01', '2026-12-31', NULL"),
                ("a day before 1900", "'Old', '1899-12-31', '2026-12-31', 1"),
                ("a day after 9999", "'Far', '2026-12-01', '10000-01-01', 1"),
                (
                    "its end before its start",
                    "'December', '2026-12-31', '2026-12-30', 1",
                ),
                (
                    "an income of zero",
                    "'December', '2026-12-01', '2026-12-31', 0",
                ),
                (
                    "a negative income",
                    "'December', '2026-12-01', '2026-12-31', -1",
                ),
                (
                    "too much income",
                    "'December', '2026-12-01', '2026-12-31', 100000000000",
                ),
                (
                    "a fraction of a centavo",
                    "'December', '2026-12-01', '2026-12-31', 1.5",
                ),
            ] {
                assert!(
                    insert_budget(connection, values).is_err(),
                    "accepted a budget with {reason}"
                );
            }
            assert_eq!(count_rows(connection, "budgets"), 0);

            insert_budget(connection, VALID_BUDGET)?;
            insert_planned_expense(connection, VALID_PLANNED_EXPENSE)?;
            for (reason, values) in [
                ("the same category twice", VALID_PLANNED_EXPENSE),
                ("no budget", "NULL, 'transport', 1"),
                ("a budget that does not exist", "2, 'transport', 1"),
                ("no category", "1, NULL, 1"),
                ("no amount", "1, 'transport', NULL"),
                ("an amount of zero", "1, 'transport', 0"),
                ("a negative amount", "1, 'transport', -1"),
                ("too large an amount", "1, 'transport', 100000000000"),
            ] {
                assert!(
                    insert_planned_expense(connection, values).is_err(),
                    "accepted a planned expense with {reason}"
                );
            }
            assert_eq!(count_rows(connection, "planned_expenses"), 1);
            Ok(())
        })
        .unwrap();
}

#[test]
fn deleting_a_budget_deletes_its_planned_expenses_and_its_id_is_not_used_again() {
    let folder = TempDir::new().unwrap();

    Database::new(folder.path())
        .with_connection(|connection| {
            for budget_id in [1, 2] {
                insert_budget(connection, VALID_BUDGET)?;
                for category in ["food", "transport"] {
                    insert_planned_expense(connection, &format!("{budget_id}, '{category}', 1"))?;
                }
            }

            connection.execute("DELETE FROM budgets WHERE id = 2", [])?;

            assert_eq!(count_rows(connection, "planned_expenses"), 2);
            insert_budget(connection, VALID_BUDGET)?;
            assert_eq!(connection.last_insert_rowid(), 3);
            Ok(())
        })
        .unwrap();
}

/// The values of `insert_loan`, for one of each kind.
const VALID_INSTALLMENT: &str =
    "'installment', 'Home Credit', 150000, NULL, NULL, 12, 3, '2027-01-15', 'monthly'";
const VALID_BORROWED: &str = "'borrowed', 'Ana', 300000, 1, '2026-12-24', NULL, 0, NULL, NULL";
const VALID_LENT: &str = "'lent', 'Ben', 50000, 2, '2026-12-24', NULL, 0, NULL, NULL";

fn insert_loan(connection: &Connection, values: &str) -> Result<usize, rusqlite::Error> {
    connection.execute(
        &format!(
            "INSERT INTO loans
                 (kind, name, amount_centavos, account_id, loan_date, payment_count,
                  paid_before_count, next_due_date, payment_interval)
             VALUES ({values})"
        ),
        [],
    )
}

/// The values are the type, amount, loan, and what no entry of a loan has: a second account, category, and note.
fn insert_loan_entry(connection: &Connection, values: &str) -> Result<usize, rusqlite::Error> {
    connection.execute(
        &format!(
            "INSERT INTO entries
                 (entry_type, amount_centavos, loan_id, to_account_id, category, note, account_id,
                  occurred_at)
             VALUES ({values}, 1, '2026-12-24T18:30')"
        ),
        [],
    )
}

fn insert_planned_loan(connection: &Connection, values: &str) -> Result<usize, rusqlite::Error> {
    connection.execute(
        &format!(
            "INSERT INTO planned_loans (budget_id, loan_id, amount_centavos) VALUES ({values})"
        ),
        [],
    )
}

#[test]
fn the_tables_accept_the_lowest_and_highest_values_of_a_loan() {
    let folder = TempDir::new().unwrap();

    create_database_with_accounts(folder.path())
        .with_connection(|connection| {
            let longest_name = "🎄".repeat(50);
            for values in [
                VALID_INSTALLMENT,
                // The same once more
                VALID_INSTALLMENT,
                VALID_BORROWED,
                VALID_LENT,
                "'installment', 'a', 1, NULL, NULL, 1, 0, '1900-01-01', 'daily'",
                "'installment', 'a', 99999999999, NULL, NULL, 3650, 3649, '9999-12-31', 'weekly'",
                "'borrowed', 'a', 99999999999, 1, '1900-01-01', 3650, 0, NULL, 'yearly'",
                &format!("'lent', '{longest_name}', 1, 1, '9999-12-31', NULL, 0, NULL, NULL"),
            ] {
                insert_loan(connection, values)?;
            }
            for values in [
                "'payment', 1, 1, NULL, NULL, NULL",
                "'payment', 99999999999, 1, NULL, NULL, NULL",
                "'borrowing', 300000, 3, NULL, NULL, NULL",
                "'lending', 50000, 4, NULL, NULL, NULL",
                "'repayment', 50000, 4, NULL, NULL, NULL",
            ] {
                insert_loan_entry(connection, values)?;
            }
            insert_budget(connection, VALID_BUDGET)?;
            for values in ["1, 1, 1", "1, 2, 99999999999"] {
                insert_planned_loan(connection, values)?;
            }
            Ok(())
        })
        .unwrap();
}

#[test]
fn the_tables_refuse_invalid_loans() {
    let folder = TempDir::new().unwrap();

    create_database_with_accounts(folder.path())
        .with_connection(|connection| {
            for (reason, valid, old, new) in [
                ("no kind", VALID_LENT, "'lent'", "NULL"),
                ("an unknown kind", VALID_LENT, "'lent'", "'given'"),
                ("no name", VALID_LENT, "'Ben'", "NULL"),
                ("an empty name", VALID_LENT, "'Ben'", "''"),
                ("no amount", VALID_LENT, "50000", "NULL"),
                ("an amount of zero", VALID_LENT, "50000", "0"),
                ("a negative amount", VALID_LENT, "50000", "-1"),
                ("too large an amount", VALID_LENT, "50000", "100000000000"),
                ("no account", VALID_LENT, "50000, 2", "50000, NULL"),
                (
                    "an account that does not exist",
                    VALID_LENT,
                    "50000, 2",
                    "50000, 3",
                ),
                ("no date", VALID_BORROWED, "'2026-12-24'", "NULL"),
                (
                    "a date before 1900",
                    VALID_BORROWED,
                    "2026-12-24",
                    "1899-12-31",
                ),
                (
                    "a date after 9999",
                    VALID_BORROWED,
                    "2026-12-24",
                    "10000-01-01",
                ),
                (
                    "a schedule for a lent loan",
                    VALID_LENT,
                    "NULL, 0, NULL, NULL",
                    "3, 0, NULL, 'monthly'",
                ),
                (
                    "payments without an interval",
                    VALID_BORROWED,
                    "NULL, 0, NULL, NULL",
                    "3, 0, NULL, NULL",
                ),
                (
                    "an interval without payments",
                    VALID_BORROWED,
                    "NULL, 0, NULL, NULL",
                    "NULL, 0, NULL, 'monthly'",
                ),
                (
                    "payments already made for a personal loan",
                    VALID_BORROWED,
                    "NULL, 0, NULL, NULL",
                    "3, 1, NULL, 'monthly'",
                ),
                (
                    "a next due date for a personal loan",
                    VALID_BORROWED,
                    "NULL, 0, NULL, NULL",
                    "3, 0, '2027-01-15', 'monthly'",
                ),
                (
                    "an installment loan without payments",
                    VALID_INSTALLMENT,
                    "12, 3, '2027-01-15', 'monthly'",
                    "NULL, 0, '2027-01-15', NULL",
                ),
                ("no payments at all", VALID_INSTALLMENT, "12, 3", "0, 0"),
                ("too many payments", VALID_INSTALLMENT, "12, 3", "3651, 3"),
                (
                    "every payment already made",
                    VALID_INSTALLMENT,
                    "12, 3",
                    "12, 12",
                ),
                (
                    "less than no payments made",
                    VALID_INSTALLMENT,
                    "12, 3",
                    "12, -1",
                ),
                (
                    "an unknown number of payments made",
                    VALID_INSTALLMENT,
                    "12, 3",
                    "12, NULL",
                ),
                (
                    "an unknown interval",
                    VALID_INSTALLMENT,
                    "'monthly'",
                    "'hourly'",
                ),
                (
                    "no next due date",
                    VALID_INSTALLMENT,
                    "'2027-01-15'",
                    "NULL",
                ),
                (
                    "a next due date before 1900",
                    VALID_INSTALLMENT,
                    "2027-01-15",
                    "1899-12-31",
                ),
                (
                    "an account of an installment loan",
                    VALID_INSTALLMENT,
                    "150000, NULL",
                    "150000, 1",
                ),
                (
                    "a date of an installment loan",
                    VALID_INSTALLMENT,
                    "NULL, NULL",
                    "NULL, '2026-12-24'",
                ),
            ] {
                assert!(valid.contains(old), "{reason}");
                assert!(
                    insert_loan(connection, &valid.replacen(old, new, 1)).is_err(),
                    "accepted a loan with {reason}"
                );
            }
            let too_long = VALID_LENT.replace("Ben", &"a".repeat(51));
            assert!(insert_loan(connection, &too_long).is_err());
            assert_eq!(count_rows(connection, "loans"), 0);
            Ok(())
        })
        .unwrap();
}

#[test]
fn the_tables_refuse_invalid_entries_and_plans_of_a_loan() {
    let folder = TempDir::new().unwrap();

    create_database_with_accounts(folder.path())
        .with_connection(|connection| {
            insert_loan(connection, VALID_BORROWED)?;
            insert_loan_entry(connection, "'borrowing', 300000, 1, NULL, NULL, NULL")?;
            for entry_type in ["borrowing", "lending", "payment", "repayment"] {
                // The first is refused for a second one of the same loan as well
                for (reason, values) in [
                    ("no loan", "1, NULL, NULL, NULL, NULL"),
                    ("a loan that does not exist", "1, 9, NULL, NULL, NULL"),
                    ("a second account", "1, 1, 2, NULL, NULL"),
                    ("a category", "1, 1, NULL, 'food', NULL"),
                    ("a note", "1, 1, NULL, NULL, 'Thanks'"),
                    ("an amount of zero", "0, 1, NULL, NULL, NULL"),
                    ("a negative amount", "-1, 1, NULL, NULL, NULL"),
                    ("too large an amount", "100000000000, 1, NULL, NULL, NULL"),
                ] {
                    assert!(
                        insert_loan_entry(connection, &format!("'{entry_type}', {values}"))
                            .is_err(),
                        "accepted a {entry_type} with {reason}"
                    );
                }
            }
            for (reason, values) in [
                (
                    "a second borrowing",
                    "'borrowing', 300000, 1, NULL, NULL, NULL",
                ),
                (
                    "a lending beside a borrowing",
                    "'lending', 300000, 1, NULL, NULL, NULL",
                ),
                (
                    "an expense that has a loan",
                    "'expense', 1, 1, NULL, 'food', NULL",
                ),
                (
                    "a transfer that has a loan",
                    "'transfer', 1, 1, 2, NULL, NULL",
                ),
                (
                    "an adjustment that has a loan",
                    "'adjustment', 1, 1, NULL, NULL, NULL",
                ),
            ] {
                assert!(
                    insert_loan_entry(connection, values).is_err(),
                    "accepted {reason}"
                );
            }
            assert_eq!(count_rows(connection, "entries"), 1);

            insert_budget(connection, VALID_BUDGET)?;
            insert_planned_loan(connection, "1, 1, 1")?;
            for (reason, values) in [
                ("the same loan twice", "1, 1, 1"),
                ("no budget", "NULL, 2, 1"),
                ("a budget that does not exist", "2, 2, 1"),
                ("no loan", "1, NULL, 1"),
                ("no amount", "1, 2, NULL"),
                ("an amount of zero", "1, 2, 0"),
                ("too large an amount", "1, 2, 100000000000"),
            ] {
                assert!(
                    insert_planned_loan(connection, values).is_err(),
                    "accepted a planned loan with {reason}"
                );
            }
            Ok(())
        })
        .unwrap();
}

#[test]
fn deleting_a_loan_deletes_its_entries_but_no_plans_and_its_id_is_not_used_again() {
    let folder = TempDir::new().unwrap();

    create_database_with_accounts(folder.path())
        .with_connection(|connection| {
            insert_values(connection, VALID_VALUES)?;
            insert_budget(connection, VALID_BUDGET)?;
            for loan_id in [1, 2] {
                insert_loan(connection, VALID_BORROWED)?;
                for entry_type in ["borrowing", "payment", "payment"] {
                    insert_loan_entry(
                        connection,
                        &format!("'{entry_type}', 100, {loan_id}, NULL, NULL, NULL"),
                    )?;
                }
                insert_planned_loan(connection, &format!("1, {loan_id}, 100"))?;
            }

            connection.execute("DELETE FROM loans WHERE id = 2", [])?;

            assert_eq!(count_rows(connection, "entries"), 4);
            assert_eq!(count_rows(connection, "planned_loans"), 2);
            insert_loan(connection, VALID_BORROWED)?;
            assert_eq!(connection.last_insert_rowid(), 3);

            connection.execute("DELETE FROM budgets WHERE id = 1", [])?;
            assert_eq!(count_rows(connection, "planned_loans"), 0);
            // The account of a loan stays, even when no entry uses it
            connection.execute("DELETE FROM entries", [])?;
            assert!(
                connection
                    .execute("DELETE FROM accounts WHERE id = 1", [])
                    .is_err()
            );
            Ok(())
        })
        .unwrap();
}

/// The rules for `Look` in 008's data-model.md.
#[test]
fn the_table_accepts_one_look_and_refuses_invalid_ones() {
    let folder = TempDir::new().unwrap();

    create_database_with_accounts(folder.path())
        .with_connection(|connection| {
            let insert = |values: &str| {
                connection.execute(
                    &format!("INSERT INTO preferences (id, theme, mode) VALUES ({values})"),
                    [],
                )
            };
            for invalid in [
                "0, 'sakura', 'dark'",
                "2, 'sakura', 'dark'",
                "1, NULL, 'dark'",
                "1, '', 'dark'",
                "1, 'Sakura', 'dark'",
                "1, 'pink', 'dark'",
                "1, 1, 'dark'",
                "1, 'sakura', NULL",
                "1, 'sakura', ''",
                "1, 'sakura', 'Light'",
                "1, 'sakura', 'dim'",
                "1, 'sakura', 1",
            ] {
                assert!(insert(invalid).is_err(), "{invalid}");
            }
            for theme in ["standard", "sakura"] {
                for mode in ["dark", "light"] {
                    insert(&format!("1, '{theme}', '{mode}'"))?;
                    assert!(insert("1, 'standard', 'dark'").is_err(), "a second row");
                    assert!(insert("NULL, 'standard', 'dark'").is_err(), "a second row");
                    connection.execute("DELETE FROM preferences", [])?;
                }
            }
            Ok(())
        })
        .unwrap();
}

#[test]
fn a_file_that_is_not_a_database_gives_an_error_and_is_left_unchanged() {
    let folder = TempDir::new().unwrap();
    let damaged = b"This was a database once, but something wrote over it.".repeat(40);
    fs::write(database_file(folder.path()), &damaged).unwrap();

    let result = count_entries(&Database::new(folder.path()));

    assert!(matches!(result, Err(CommandError::Storage { .. })));
    assert_eq!(fs::read(database_file(folder.path())).unwrap(), damaged);
}

#[test]
fn a_partly_damaged_database_gives_an_error_and_is_left_unchanged() {
    let folder = TempDir::new().unwrap();
    let database = create_database_with_accounts(folder.path());
    database
        .with_connection(|connection| Ok(insert_values(connection, VALID_VALUES)?))
        .unwrap();
    drop(database);
    // The first page, which holds the header and schema, stays intact
    let mut damaged = fs::read(database_file(folder.path())).unwrap();
    damaged[4096..].fill(0xAA);
    fs::write(database_file(folder.path()), &damaged).unwrap();

    let result = Database::new(folder.path()).with_connection(|_| Ok(()));

    assert!(matches!(result, Err(CommandError::Storage { .. })));
    assert_eq!(fs::read(database_file(folder.path())).unwrap(), damaged);
}

#[test]
fn opening_is_tried_again_after_a_failure() {
    let folder = TempDir::new().unwrap();
    let database = Database::new(folder.path());
    // A folder with the file's name cannot be opened as a database
    fs::create_dir(database_file(folder.path())).unwrap();
    assert!(matches!(
        count_entries(&database),
        Err(CommandError::Storage { .. })
    ));

    fs::remove_dir(database_file(folder.path())).unwrap();

    assert_eq!(count_entries(&database).unwrap(), 0);
}

/// The app closes only after this, so that nothing is lost that the user did just before. 007 FR-014
#[test]
fn changes_that_still_wait_for_others_are_finished_before_the_app_closes() {
    let folder = TempDir::new().unwrap();
    let database = create_database_with_accounts(folder.path());
    let (report_reading, is_reading) = mpsc::channel();

    thread::scope(|scope| {
        scope.spawn(|| {
            database.with_connection(|_| {
                report_reading.send(()).unwrap();
                thread::sleep(Duration::from_millis(300));
                Ok(())
            })
        });
        is_reading.recv().unwrap();
        scope.spawn(|| {
            database.with_connection(|connection| {
                connection.execute(
                    "INSERT INTO preferences (id, theme) VALUES (1, 'sakura')",
                    [],
                )?;
                Ok(())
            })
        });
        thread::sleep(Duration::from_millis(100));

        database.wait_until_unused();

        // Without the lock of `database`, which would wait for the change too
        let connection = Connection::open(database_file(folder.path())).unwrap();
        assert_eq!(count_rows(&connection, "preferences"), 1);
    });
}

#[test]
fn the_data_folder_can_be_overridden_only_in_test_builds() {
    let default_folder = PathBuf::from("default");
    let override_folder = PathBuf::from("override");

    let choose = |override_folder: Option<&PathBuf>, is_override_allowed| {
        choose_data_folder(
            default_folder.clone(),
            override_folder.cloned(),
            is_override_allowed,
        )
    };

    assert_eq!(choose(Some(&override_folder), true), override_folder);
    assert_eq!(choose(Some(&override_folder), false), default_folder);
    assert_eq!(choose(None, true), default_folder);
    assert_eq!(choose(None, false), default_folder);
}
