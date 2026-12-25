//! The money that moves for loans: in balances, lists, and what is left (006 FR-013 to FR-021).

mod common;

use std::path::Path;
use std::sync::Barrier;
use std::thread;

use common::{
    ACCOUNT_ID, OPENING_CENTAVOS, Random, TestApp, borrowed_input, day_from_today, expense_input,
    insert_account, insert_adjustment, insert_income, insert_loan, insert_loan_entry,
    installment_input, lent_input, read_output_of, today, write_balance,
};
use rusqlite::Connection;
use serde_json::{Value, json};
use tempfile::TempDir;

/// The account that is added after the one with `ACCOUNT_ID`.
const OTHER_ACCOUNT_ID: i64 = ACCOUNT_ID + 1;
const INSTALLMENT: &str = "NULL, NULL, 12, 3, '2027-01-15', 'monthly'";

fn personal(account_id: i64) -> String {
    format!("{account_id}, '2026-12-01', NULL, 0, NULL, NULL")
}

/// Opens the app with two accounts and one loan of each kind, all with entries. They have the IDs 1 to 3.
fn open_with_loans(folder: &Path) -> TestApp {
    let app = TestApp::open_with_money(folder);
    assert_eq!(insert_account(folder, "GCash", "eWallet"), OTHER_ACCOUNT_ID);
    insert_loan(folder, "installment", "Home Credit", 150_000, INSTALLMENT);
    insert_loan(
        folder,
        "borrowed",
        "Ana",
        300_000,
        &personal(OTHER_ACCOUNT_ID),
    );
    insert_loan(folder, "lent", "Ben", 50_000, &personal(ACCOUNT_ID));
    for (entry_type, loan_id, account_id, centavos, occurred_at) in [
        (
            "borrowing",
            2,
            OTHER_ACCOUNT_ID,
            300_000,
            "2026-12-01T09:00",
        ),
        ("lending", 3, ACCOUNT_ID, 50_000, "2026-12-01T10:00"),
        ("payment", 1, OTHER_ACCOUNT_ID, 150_000, "2026-12-05T08:00"),
        ("repayment", 3, OTHER_ACCOUNT_ID, 20_000, "2026-12-04T08:00"),
        ("payment", 2, ACCOUNT_ID, 10_000, "2026-12-06T08:00"),
    ] {
        insert_loan_entry(
            folder,
            entry_type,
            loan_id,
            account_id,
            centavos,
            occurred_at,
        );
    }
    app
}

fn find_loan(overview: &Value, id: i64) -> Value {
    let loans = overview["loans"].as_array().unwrap();
    loans.iter().find(|loan| loan["id"] == id).unwrap().clone()
}

fn list(overview: &Value, list: &str, field: &str) -> Vec<Value> {
    let entries = overview[list].as_array().unwrap();
    entries.iter().map(|entry| entry[field].clone()).collect()
}

#[test]
fn every_type_of_entry_changes_its_balance() {
    let folder = TempDir::new().unwrap();
    let app = open_with_loans(folder.path());
    insert_adjustment(folder.path(), OTHER_ACCOUNT_ID, -5_000, "2026-12-07T08:00");
    app.create_entry(expense_input(json!({ "amount": "12.50" })))
        .unwrap();
    app.create_entry(expense_input(json!({
        "entryType": "transfer", "amount": "100", "category": null,
        "toAccountId": OTHER_ACCOUNT_ID,
    })))
    .unwrap();

    let wallet = OPENING_CENTAVOS - 50_000 - 10_000 - 1_250 - 10_000;
    let gcash = 300_000 - 150_000 + 20_000 - 5_000 + 10_000;
    assert_eq!(app.read_account_balance(ACCOUNT_ID), wallet);
    assert_eq!(app.read_account_balance(OTHER_ACCOUNT_ID), gcash);
    assert_eq!(app.get_overview(1)["balanceCentavos"], wallet + gcash);
}

#[test]
fn balances_are_exact_at_25_trillion_pesos_above_and_below_zero() {
    const LARGEST: i64 = 2_500_000_000_000_000;
    for sign in [1, -1] {
        let folder = TempDir::new().unwrap();
        let app = open_with_loans(folder.path());
        let wallet = app.read_account_balance(ACCOUNT_ID);
        let gcash = app.read_account_balance(OTHER_ACCOUNT_ID);
        insert_adjustment(
            folder.path(),
            ACCOUNT_ID,
            sign * LARGEST - wallet - gcash,
            "2026-12-07T08:00",
        );

        assert_eq!(app.get_overview(1)["balanceCentavos"], sign * LARGEST);
        assert_eq!(app.read_account_balance(ACCOUNT_ID), sign * LARGEST - gcash);
    }
}

#[test]
fn money_of_loans_is_in_both_lists() {
    let folder = TempDir::new().unwrap();
    let app = open_with_loans(folder.path());
    // It changed no balance, so there is nothing to list
    insert_loan(folder.path(), "lent", "Carl", 100, &personal(ACCOUNT_ID));

    let overview = app.get_overview(100);
    assert_eq!(
        list(&overview, "entries", "entryType"),
        [
            "payment",
            "payment",
            "repayment",
            "lending",
            "borrowing",
            "income"
        ]
    );
    assert_eq!(
        list(&overview, "entries", "loanId"),
        [
            json!(2),
            json!(1),
            json!(3),
            json!(3),
            json!(2),
            json!(null)
        ]
    );
    assert_eq!(
        list(&overview, "recentlyAdded", "entryType"),
        [
            "payment",
            "repayment",
            "payment",
            "lending",
            "borrowing",
            "income"
        ]
    );
    assert_eq!(
        overview["entries"][0],
        json!({
            "id": 6,
            "entryType": "payment",
            "amountCentavos": 10_000,
            "category": null,
            "accountId": ACCOUNT_ID,
            "toAccountId": null,
            "loanId": 2,
            "note": null,
            "occurredAt": "2026-12-06T08:00",
        })
    );

    let shortened = app.get_overview(2);
    assert_eq!(list(&shortened, "entries", "loanId"), [2, 1]);
    assert_eq!(shortened["hasMore"], true);
}

#[test]
fn every_loan_is_listed_with_what_is_paid_and_left_also_after_a_restart() {
    let folder = TempDir::new().unwrap();
    let app = open_with_loans(folder.path());

    let overview = app.get_overview(1);
    let describe = |id| {
        let loan = find_loan(&overview, id);
        ["totalCentavos", "paidCentavos", "leftCentavos", "paidCount"]
            .map(|field| loan[field].clone())
    };
    assert_eq!(
        describe(1),
        [json!(1_800_000), json!(600_000), json!(1_200_000), json!(4)]
    );
    assert_eq!(
        describe(2),
        [json!(300_000), json!(10_000), json!(290_000), json!(null)]
    );
    assert_eq!(
        describe(3),
        [json!(50_000), json!(20_000), json!(30_000), json!(null)]
    );
    let installment = find_loan(&overview, 1);
    assert_eq!(installment["nextDueDate"], "2027-02-15");
    assert_eq!(installment["accountId"], json!(null));
    assert_eq!(find_loan(&overview, 2)["date"], "2026-12-01");
    assert_eq!(
        find_loan(&overview, 3)["undoneChanges"],
        json!([
            { "accountId": ACCOUNT_ID, "centavos": 50_000 },
            { "accountId": OTHER_ACCOUNT_ID, "centavos": -20_000 },
        ])
    );
    assert_eq!(overview["openLoan"], json!(null));

    drop(app);
    assert_eq!(TestApp::open(folder.path()).get_overview(1), overview);
}

#[test]
fn an_entry_of_a_loan_cannot_be_changed_or_deleted_like_others() {
    let folder = TempDir::new().unwrap();
    let app = open_with_loans(folder.path());
    let before = app.get_overview(100);
    let error = json!({
        "kind": "inUse",
        "message": "This belongs to a loan. You can change it on the Loans page.",
    });

    for id in 2..=6 {
        assert_eq!(app.delete_entry(&json!(id)), Err(error.clone()));
        assert_eq!(
            app.update_entry(&json!(id), expense_input(json!({}))),
            Err(error.clone())
        );
    }
    for entry_type in ["borrowing", "lending", "payment", "repayment"] {
        let input = expense_input(json!({ "entryType": entry_type }));
        for refused in [
            app.create_entry(input.clone()),
            app.update_entry(&json!(1), input),
        ] {
            assert_eq!(refused.unwrap_err()["fields"][0]["field"], "entryType");
        }
    }
    assert_eq!(app.get_overview(100), before);
}

#[test]
fn an_account_that_a_loan_or_payment_uses_cannot_be_deleted() {
    let folder = TempDir::new().unwrap();
    let app = open_with_loans(folder.path());
    let refuse = |id: i64| app.delete_account(&json!(id)).unwrap_err();

    assert_eq!(
        refuse(OTHER_ACCOUNT_ID),
        json!({
            "kind": "inUse",
            "message": "GCash is used by 1 loan and 2 loan payments. Delete them on the Loans page \
                        first, or choose another account for a loan without payments.",
        })
    );
    assert_eq!(
        refuse(ACCOUNT_ID)["message"],
        "Wallet is used by 1 entry, 1 loan, and 1 loan payment. Delete the loans and loan payments on \
         the Loans page first, or choose another account for a loan without payments. Then move or \
         delete the rest."
    );

    // This loan changed no balance
    let unused = insert_account(folder.path(), "BPI", "bank");
    insert_loan(folder.path(), "borrowed", "Carl", 100, &personal(unused));
    assert_eq!(
        refuse(unused)["message"],
        "BPI is used by 1 loan. Delete it on the Loans page first, or choose another account for a \
         loan without payments."
    );
    let message = &app.get_overview(1)["accounts"][2]["inUseMessage"];
    assert_eq!(*message, refuse(unused)["message"]);
}

/// FR-046. Runs in the second process.
#[test]
fn use_loans_with_names_and_amounts() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_income(folder.path(), ACCOUNT_ID, 7_654_321);
    let id = insert_loan(
        folder.path(),
        "borrowed",
        "Maria Secret",
        1_234_567,
        &personal(ACCOUNT_ID),
    );
    insert_loan_entry(
        folder.path(),
        "borrowing",
        id,
        ACCOUNT_ID,
        1_234_567,
        "2026-12-01T09:00",
    );
    app.get_overview(100);
    app.delete_entry(&json!(2)).unwrap_err();
    app.delete_account(&json!(ACCOUNT_ID)).unwrap_err();
    app.rename_loan(&json!(id), "").unwrap_err();
    app.update_loan(&json!(id), borrowed_input(json!({ "amount": "no" })))
        .unwrap_err();
    app.delete_payment(&json!(2)).unwrap_err();
    app.delete_loan(&json!(id)).unwrap();
}

#[test]
fn names_and_amounts_of_loans_are_never_written_to_the_output() {
    let output = read_output_of("use_loans_with_names_and_amounts");
    for private in ["Maria", "Secret", "1234567", "12,345.67", "7654321"] {
        assert!(!output.contains(private), "{output}");
    }
}

const CHANGED_MESSAGE: &str =
    "This loan has changed since you opened this. Close it and look at the loan again.";

fn is_changed(result: &Result<Value, Value>) -> bool {
    *result == Err(json!({ "kind": "notFound", "message": CHANGED_MESSAGE }))
}

#[test]
fn a_scheduled_payment_covers_the_earliest_due_date_and_lowers_its_account() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_income(folder.path(), ACCOUNT_ID, 1_000_000);
    // Three of them are overdue, and the last one is far away
    let id = &app
        .create_loan(installment_input(json!({
            "paymentCount": "5", "paidBeforeCount": "1", "nextDueDate": "2024-01-31",
        })))
        .unwrap()["id"];

    for (paid_count, next_due_date) in [
        (2, json!("2024-02-29")),
        (3, json!("2024-03-31")),
        (4, json!("2024-04-30")),
        (5, json!(null)),
    ] {
        let entry = app.pay(id, ACCOUNT_ID, "ignored").unwrap();

        assert_eq!(entry["entryType"], "payment");
        assert_eq!(entry["amountCentavos"], 150_000);
        assert_eq!(entry["loanId"], *id);
        assert_eq!(app.list_entries(1, "id")[0], entry["id"]);
        let loan = app.find_loan(id);
        assert_eq!(loan["paidCount"], paid_count);
        assert_eq!(loan["nextDueDate"], next_due_date);
        assert_eq!(loan["leftCentavos"], 150_000 * (5 - paid_count));
        assert_eq!(
            app.read_account_balance(ACCOUNT_ID),
            1_000_000 - 150_000 * (paid_count - 1)
        );
    }

    assert_eq!(app.find_loan(id)["status"], "paid");
    assert!(is_changed(&app.pay(id, ACCOUNT_ID, "")));
    let overview = app.get_overview(10);
    drop(app);
    assert_eq!(TestApp::open(folder.path()).get_overview(10), overview);
}

#[test]
fn the_payments_of_an_uneven_loan_add_up_to_it() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let id = &app
        .create_loan(borrowed_input(json!({
            "amount": "1,000", "isScheduled": true, "paymentCount": "3",
        })))
        .unwrap()["id"];

    let paid: Vec<Value> = (0..3)
        .map(|_| app.pay(id, ACCOUNT_ID, "").unwrap()["amountCentavos"].clone())
        .collect();

    assert_eq!(paid, [33_333, 33_333, 33_334]);
    assert_eq!(app.find_loan(id)["status"], "paid");
    assert_eq!(app.read_account_balance(ACCOUNT_ID), 0);
}

/// The example of Story 2
#[test]
fn money_goes_back_and_forth_in_any_amounts_until_nothing_is_left() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let gcash = insert_account(folder.path(), "GCash", "eWallet");
    let balances = || [ACCOUNT_ID, gcash].map(|id| app.read_account_balance(id));

    let ana = &app
        .create_loan(borrowed_input(json!({ "accountId": gcash })))
        .unwrap()["id"];
    assert_eq!(balances(), [100_000, 300_000]);
    let ben = &app.create_loan(lent_input(json!({}))).unwrap()["id"];
    assert_eq!(balances(), [50_000, 300_000]);

    let received = app.pay(ben, ACCOUNT_ID, "200").unwrap();
    assert_eq!(received["entryType"], "repayment");
    assert_eq!(balances(), [70_000, 300_000]);
    let loan = app.find_loan(ben);
    assert_eq!(
        [
            &loan["paidCentavos"],
            &loan["leftCentavos"],
            &loan["status"]
        ],
        [&json!(20_000), &json!(30_000), &json!("open")]
    );
    // It can come back to another account
    app.pay(ben, gcash, "300").unwrap();
    assert_eq!(balances(), [70_000, 330_000]);
    assert_eq!(app.find_loan(ben)["status"], "paid");

    app.pay(ana, gcash, "2,999.99").unwrap();
    app.pay(ana, ACCOUNT_ID, "0.01").unwrap();
    assert_eq!(balances(), [69_999, 30_001]);
    assert_eq!(app.find_loan(ana)["status"], "paid");
    assert!(is_changed(&app.pay(ana, ACCOUNT_ID, "0.01")));

    // None of it is income or an expense
    let types = app.list_entries(10, "entryType");
    assert_eq!(types.iter().filter(|kind| **kind == "income").count(), 1);
    assert!(!types.contains(&json!("expense")));
    assert_eq!(types.len(), 7);
}

#[test]
fn a_payment_changes_a_balance_whatever_its_date_is() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let date = day_from_today(-10);
    let id = &app
        .create_loan(borrowed_input(json!({ "date": date })))
        .unwrap()["id"];

    let input = json!({
        "amount": "100", "accountId": ACCOUNT_ID, "date": date, "shownLeftCentavos": 300_000,
    });
    let payment = app.create_payment(id, input).unwrap();

    assert!(payment["occurredAt"].as_str().unwrap().starts_with(&date));
    assert_eq!(
        app.read_account_balance(ACCOUNT_ID),
        OPENING_CENTAVOS - 10_000
    );
}

#[test]
fn a_payment_that_is_refused_or_cannot_be_stored_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let empty = insert_account(folder.path(), "GCash", "eWallet");
    let scheduled = &app.create_loan(installment_input(json!({}))).unwrap()["id"];
    let earlier = json!({ "date": day_from_today(-1) });
    let borrowed = &app.create_loan(borrowed_input(earlier)).unwrap()["id"];
    let before = app.get_overview(10);

    for (result, field, message) in [
        (
            app.pay(scheduled, ACCOUNT_ID, ""),
            "account",
            "This account has less than ₱1,500.00. Choose another one.",
        ),
        (
            app.pay(scheduled, empty, ""),
            "account",
            "This account is empty. Choose another one, or log income to it first.",
        ),
        (
            app.pay(borrowed, ACCOUNT_ID, "1,000.01"),
            "balance",
            "This is more than the account has. Enter ₱1,000.00 or less, or choose another account.",
        ),
        (
            app.pay(borrowed, ACCOUNT_ID, "3,000.01"),
            "amount",
            "Only ₱3,000.00 is left. Enter that or less.",
        ),
        (app.pay(borrowed, 99, "1"), "account", "Choose an account."),
    ] {
        let expected = json!({ "field": field, "message": message });
        let mut fields = result.unwrap_err()["fields"].clone();
        fields[0].as_object_mut().unwrap().remove("index");
        assert_eq!(fields, json!([expected]));
    }

    let input = json!({
        "amount": "1", "accountId": ACCOUNT_ID, "date": today(), "shownLeftCentavos": 299_999,
    });
    assert!(is_changed(&app.create_payment(borrowed, input.clone())));
    assert_eq!(
        app.create_payment(&json!(99), input),
        Err(json!({ "kind": "notFound", "message": "This loan no longer exists." }))
    );

    let connection = Connection::open(folder.path().join("pocket.db")).unwrap();
    connection
        .execute_batch(
            "CREATE TRIGGER refuse BEFORE INSERT ON entries
             BEGIN SELECT RAISE(ABORT, 'refused by the test'); END",
        )
        .unwrap();
    let error = app.pay(borrowed, ACCOUNT_ID, "1").unwrap_err();
    assert_eq!(error["kind"], "storage");
    connection.execute_batch("DROP TRIGGER refuse").unwrap();

    assert_eq!(app.get_overview(10), before);
}

#[test]
fn two_windows_cannot_record_the_same_payment_twice() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    insert_income(folder.path(), ACCOUNT_ID, 1_000_000);
    let id = app.create_loan(installment_input(json!({}))).unwrap()["id"].clone();
    let input = json!({
        "amount": "", "accountId": ACCOUNT_ID, "date": today(), "shownLeftCentavos": 1_800_000,
    });

    let barrier = Barrier::new(2);
    let pay_in_own_window = || {
        let window = TestApp::open(folder.path());
        window.get_overview(1);
        barrier.wait();
        window.create_payment(&id, input.clone())
    };
    let results = thread::scope(|scope| {
        [
            scope.spawn(pay_in_own_window),
            scope.spawn(pay_in_own_window),
        ]
        .map(|window| window.join().unwrap())
    });

    assert_eq!(results.iter().filter(|result| result.is_ok()).count(), 1);
    assert_eq!(
        results.iter().filter(|result| is_changed(result)).count(),
        1
    );
    assert_eq!(app.find_loan(&id)["paidCount"], 1);
    assert_eq!(app.read_account_balance(ACCOUNT_ID), 850_000);
}

/// Edge Cases of the spec: the last unpaid payment is always what is left after the others
#[test]
fn what_is_due_after_a_payment_is_deleted_adds_up_again() {
    for (deleted, due_centavos) in [(0, 33_333), (1, 33_333), (2, 33_334)] {
        let folder = TempDir::new().unwrap();
        let app = TestApp::open_with_money(folder.path());
        let input = json!({ "amount": "1,000", "isScheduled": true, "paymentCount": "3" });
        let id = &app.create_loan(borrowed_input(input)).unwrap()["id"];
        let payments: Vec<Value> = (0..3)
            .map(|_| app.pay(id, ACCOUNT_ID, "").unwrap()["id"].clone())
            .collect();
        let balance = app.read_account_balance(ACCOUNT_ID);

        assert_eq!(app.delete_payment(&payments[deleted]), Ok(Value::Null));

        let details = app.get_loan_details(id);
        let loan = &details["loan"];
        assert_eq!(loan["paidCount"], 2);
        assert_eq!(loan["leftCentavos"], due_centavos);
        assert_eq!(loan["nextPaymentCentavos"], due_centavos);
        assert_eq!(app.read_account_balance(ACCOUNT_ID), balance + due_centavos);
        assert_eq!(details["history"].as_array().unwrap().len(), 3);
        let due_dates = details["dueDates"].as_array().unwrap();
        let statuses: Vec<&Value> = due_dates.iter().map(|due| &due["status"]).collect();
        assert_eq!(statuses, ["paid", "paid", "unpaid"]);
        let sum: i64 = due_dates
            .iter()
            .map(|due| due["amountCentavos"].as_i64().unwrap())
            .sum();
        assert_eq!(sum, 100_000);

        assert_eq!(
            app.pay(id, ACCOUNT_ID, "").unwrap()["amountCentavos"],
            due_centavos
        );
        assert_eq!(app.find_loan(id)["status"], "paid");
    }
}

/// FR-037
#[test]
fn only_payments_can_be_deleted_as_payments() {
    let folder = TempDir::new().unwrap();
    let app = open_with_loans(folder.path());
    let not_found = json!({ "kind": "notFound", "message": "This payment no longer exists." });
    let before = app.get_overview(100);

    // Income, borrowing, lending, and nothing at all. Payments already made are no payments either
    for id in [1, 2, 3, 99] {
        assert_eq!(app.delete_payment(&json!(id)), Err(not_found.clone()));
    }
    assert_eq!(app.get_overview(100), before);
    let folder_of_refused = Connection::open(folder.path().join("pocket.db")).unwrap();
    folder_of_refused
        .execute_batch(
            "CREATE TRIGGER refuse BEFORE DELETE ON entries
             BEGIN SELECT RAISE(ABORT, 'refused by the test'); END",
        )
        .unwrap();
    assert_eq!(
        app.delete_payment(&json!(4)).unwrap_err()["kind"],
        "storage"
    );
    folder_of_refused
        .execute_batch("DROP TRIGGER refuse")
        .unwrap();
    assert_eq!(app.get_overview(100), before);

    let gcash = app.read_account_balance(OTHER_ACCOUNT_ID);
    app.delete_payment(&json!(4)).unwrap();
    assert_eq!(app.read_account_balance(OTHER_ACCOUNT_ID), gcash + 150_000);
    let loan = app.find_loan(&json!(1));
    assert_eq!(loan["paidCount"], 3);
    assert_eq!(loan["hasPayments"], false);
    // What was paid back can be deleted when it is already spent
    app.delete_payment(&json!(5)).unwrap();
    assert_eq!(app.find_loan(&json!(3))["paidCentavos"], 0);
    assert_eq!(app.delete_payment(&json!(4)), Err(not_found));

    // Without its payments, everything about it can be changed again
    app.update_loan(&json!(1), installment_input(json!({ "amount": "1" })))
        .unwrap();
}

/// What the test knows about a loan, worked out without the app.
#[derive(Debug, Clone)]
struct KnownLoan {
    id: Value,
    /// Borrowed or lent, or an installment loan when it is neither.
    kind: &'static str,
    total: i64,
    paid: i64,
    /// What every payment but the last one has to be, with a schedule.
    regular: Option<i64>,
    due_count: usize,
    /// The IDs of its payments, in the order in which they were recorded.
    payments: Vec<(Value, i64)>,
}

impl KnownLoan {
    fn left(&self) -> i64 {
        self.total - self.paid
    }

    fn is_owed(&self) -> bool {
        self.kind != "lent"
    }
}

/// How one entry changes the balance of each account.
#[derive(Debug, Clone)]
struct KnownEntry {
    id: Value,
    changes: Vec<(i64, i64)>,
    loan_id: Value,
}

/// Everything that should be there after a number of changes.
#[derive(Default)]
struct Known {
    entries: Vec<KnownEntry>,
    loans: Vec<KnownLoan>,
}

const ACCOUNT_IDS: [i64; 3] = [1, 2, 3];

impl Known {
    fn balance(&self, account_id: i64) -> i64 {
        let changes = self.entries.iter().flat_map(|entry| &entry.changes);
        changes
            .filter(|(id, _)| *id == account_id)
            .map(|(_, centavos)| centavos)
            .sum()
    }

    fn add(&mut self, id: &Value, changes: Vec<(i64, i64)>, loan_id: &Value) {
        self.entries.push(KnownEntry {
            id: id.clone(),
            changes,
            loan_id: loan_id.clone(),
        });
    }

    fn check(&self, app: &TestApp, change: u32) {
        let overview = app.get_overview(10_000);
        let balances = ACCOUNT_IDS.map(|id| self.balance(id));
        for (account, expected) in overview["accounts"]
            .as_array()
            .unwrap()
            .iter()
            .zip(balances)
        {
            assert_eq!(
                account["balanceCentavos"], expected,
                "after change {change}"
            );
        }
        assert_eq!(overview["balanceCentavos"], balances.iter().sum::<i64>());

        let listed = overview["entries"].as_array().unwrap();
        assert_eq!(listed.len(), self.entries.len(), "after change {change}");
        for (id, expected) in ACCOUNT_IDS.into_iter().zip(balances) {
            let sum: i64 = listed.iter().map(|entry| read_change(entry, id)).sum();
            assert_eq!(sum, expected, "listed for {id} after change {change}");
        }

        let loans = overview["loans"].as_array().unwrap();
        assert_eq!(loans.len(), self.loans.len());
        for known in &self.loans {
            let loan = loans.iter().find(|loan| loan["id"] == known.id).unwrap();
            assert_eq!(loan["totalCentavos"], known.total, "{known:?}");
            assert_eq!(loan["paidCentavos"], known.paid, "{known:?}");
            assert_eq!(loan["leftCentavos"], known.left(), "{known:?}");
            assert_eq!(loan["status"] == "paid", known.left() == 0, "{known:?}");
        }
    }
}

/// What a listed entry says that it did to an account.
fn read_change(entry: &Value, account_id: i64) -> i64 {
    let centavos = entry["amountCentavos"].as_i64().unwrap();
    let is_own = entry["accountId"] == account_id;
    match entry["entryType"].as_str().unwrap() {
        "income" | "adjustment" | "borrowing" | "repayment" if is_own => centavos,
        "expense" | "transfer" | "lending" | "payment" if is_own => -centavos,
        "transfer" if entry["toAccountId"] == account_id => centavos,
        _ => 0,
    }
}

fn change_entries(app: &TestApp, known: &mut Known, random: &mut Random) {
    let account_id = *random.pick(&ACCOUNT_IDS);
    let other_id = account_id % 3 + 1;
    let centavos = random.below(500_000) as i64 + 1;
    let amount = write_balance(centavos);
    let none = Value::Null;
    match random.below(5) {
        0 | 1 => {
            let input = json!({
                "entryType": "income", "category": "salary", "amount": amount,
                "accountId": account_id,
            });
            let entry = app.create_entry(expense_input(input)).unwrap();
            known.add(&entry["id"], vec![(account_id, centavos)], &none);
        }
        2 => {
            let input = json!({ "amount": amount, "accountId": account_id });
            let result = app.create_entry(expense_input(input));
            assert_eq!(result.is_ok(), known.balance(account_id) >= centavos);
            if let Ok(entry) = result {
                known.add(&entry["id"], vec![(account_id, -centavos)], &none);
            }
        }
        3 => {
            let input = json!({
                "entryType": "transfer", "category": null, "amount": amount,
                "accountId": account_id, "toAccountId": other_id,
            });
            let result = app.create_entry(expense_input(input));
            assert_eq!(result.is_ok(), known.balance(account_id) >= centavos);
            if let Ok(entry) = result {
                let changes = vec![(account_id, -centavos), (other_id, centavos)];
                known.add(&entry["id"], changes, &none);
            }
        }
        _ => {
            let shown = known.balance(account_id);
            if shown != centavos {
                app.edit_account(
                    &json!(account_id),
                    &format!("Account {account_id}"),
                    "bank",
                    &amount,
                    shown,
                )
                .unwrap();
                let id = &app.get_overview(1)["recentlyAdded"][0]["id"];
                known.add(id, vec![(account_id, centavos - shown)], &none);
            }
        }
    }
}

fn delete_entry(app: &TestApp, known: &mut Known, random: &mut Random) {
    if known.entries.is_empty() {
        return;
    }
    let index = random.below(known.entries.len() as u64) as usize;
    let entry = known.entries[index].clone();
    let result = app.delete_entry(&entry.id);
    assert_eq!(result.is_ok(), entry.loan_id.is_null());
    if result.is_ok() {
        known.entries.remove(index);
    }
}

fn add_loan(app: &TestApp, known: &mut Known, random: &mut Random) {
    let account_id = *random.pick(&ACCOUNT_IDS);
    let centavos = random.below(300_000) as i64 + 100;
    let count = random.below(7) as i64 + 1;
    let kind = *random.pick(&["installment", "borrowed", "scheduled", "lent"]);
    let is_today = random.below(2) == 0;
    let personal = json!({
        "amount": write_balance(centavos),
        "accountId": account_id,
        "date": if is_today { today() } else { day_from_today(-40) },
        "isScheduled": kind == "scheduled",
        "paymentCount": count.to_string(),
    });
    let known_loan = |id: &Value, kind, total, paid, regular, due_count| KnownLoan {
        id: id.clone(),
        kind,
        total,
        paid,
        regular,
        due_count,
        payments: Vec::new(),
    };
    let (input, change) = match kind {
        "installment" => {
            let paid_before = random.below(count as u64) as i64;
            let input = installment_input(json!({
                "amount": write_balance(centavos),
                "paymentCount": count.to_string(),
                "paidBeforeCount": paid_before.to_string(),
            }));
            let loan = app.create_loan(input).unwrap();
            known.loans.push(known_loan(
                &loan["id"],
                "installment",
                centavos * count,
                centavos * paid_before,
                Some(centavos),
                (count - paid_before) as usize,
            ));
            return;
        }
        "lent" => (lent_input(personal), -centavos),
        _ => (borrowed_input(personal), centavos),
    };
    let result = app.create_loan(input);
    let is_affordable = kind != "lent" || !is_today || known.balance(account_id) >= centavos;
    assert_eq!(result.is_ok(), is_affordable);
    let Ok(loan) = result else { return };
    if is_today {
        let entry_id = &app.get_overview(1)["recentlyAdded"][0]["id"];
        known.add(entry_id, vec![(account_id, change)], &loan["id"]);
    }
    let regular = (kind == "scheduled").then_some(centavos / count);
    let own_kind = if kind == "lent" { "lent" } else { "borrowed" };
    known.loans.push(known_loan(
        &loan["id"],
        own_kind,
        centavos,
        0,
        regular,
        count as usize,
    ));
}

fn add_payment(app: &TestApp, known: &mut Known, random: &mut Random) {
    if known.loans.is_empty() {
        return;
    }
    let index = random.below(known.loans.len() as u64) as usize;
    let account_id = *random.pick(&ACCOUNT_IDS);
    let loan = known.loans[index].clone();
    let centavos = match loan.regular {
        Some(_) if loan.payments.len() + 1 == loan.due_count => loan.left(),
        Some(regular) => regular,
        None if random.below(3) == 0 => loan.left(),
        None => random.below(loan.left().max(1) as u64) as i64 + 1,
    };
    let result = app.pay(&loan.id, account_id, &write_balance(centavos));
    let is_affordable = !loan.is_owed() || known.balance(account_id) >= centavos;
    assert_eq!(result.is_ok(), loan.left() > 0 && is_affordable, "{loan:?}");
    if let Ok(entry) = result {
        assert_eq!(entry["amountCentavos"], centavos, "{loan:?}");
        let change = if loan.is_owed() { -centavos } else { centavos };
        known.add(&entry["id"], vec![(account_id, change)], &loan.id);
        known.loans[index].paid += centavos;
        known.loans[index]
            .payments
            .push((entry["id"].clone(), centavos));
    }
}

fn delete_payment(app: &TestApp, known: &mut Known, random: &mut Random) {
    let paid: Vec<usize> = (0..known.loans.len())
        .filter(|index| !known.loans[*index].payments.is_empty())
        .collect();
    if paid.is_empty() {
        return;
    }
    let loan = &mut known.loans[*random.pick(&paid)];
    let index = random.below(loan.payments.len() as u64) as usize;
    let (id, centavos) = loan.payments.remove(index);
    app.delete_payment(&id).unwrap();
    loan.paid -= centavos;
    known.entries.retain(|entry| entry.id != id);
}

/// Deletes a loan, renames it, or changes its amount, which only works without payments.
fn change_loan(app: &TestApp, known: &mut Known, random: &mut Random) {
    if known.loans.is_empty() {
        return;
    }
    let index = random.below(known.loans.len() as u64) as usize;
    let loan = known.loans[index].clone();
    match random.below(4) {
        0 => {
            app.delete_loan(&loan.id).unwrap();
            known.loans.remove(index);
            known.entries.retain(|entry| entry.loan_id != loan.id);
        }
        1 => {
            app.rename_loan(&loan.id, "Renamed").unwrap();
        }
        _ => edit_amount(app, known, random, index),
    }
}

/// Gives a loan another amount and, if it is a personal one, another account.
fn edit_amount(app: &TestApp, known: &mut Known, random: &mut Random, index: usize) {
    let loan = known.loans[index].clone();
    let shown = app.find_loan(&loan.id);
    let centavos = random.below(300_000) as i64 + 100;
    let account_id = *random.pick(&ACCOUNT_IDS);
    let count = shown["paymentCount"].as_i64();
    let values = json!({
        "amount": write_balance(centavos),
        "paymentCount": count.unwrap_or(1).to_string(),
    });
    let personal = json!({
        "amount": write_balance(centavos),
        "accountId": account_id,
        "date": shown["date"],
        "isScheduled": count.is_some(),
        "paymentCount": count.unwrap_or(1).to_string(),
    });
    let paid_before = shown["paidBeforeCount"].as_i64().unwrap();
    let input = match loan.kind {
        "installment" => {
            let mut input = installment_input(values);
            input["paidBeforeCount"] = json!(paid_before.to_string());
            input
        }
        "lent" => lent_input(personal),
        _ => borrowed_input(personal),
    };
    let origin = known
        .entries
        .iter()
        .position(|entry| entry.loan_id == loan.id);
    let result = app.update_loan(&loan.id, input);

    if !loan.payments.is_empty() {
        assert_eq!(result.unwrap_err()["kind"], "inUse", "{loan:?}");
        return;
    }
    let already_taken: i64 = origin.map_or(0, |origin| {
        let changes = &known.entries[origin].changes;
        let own = changes.iter().filter(|(id, _)| *id == account_id);
        own.map(|(_, centavos)| -centavos).sum()
    });
    let limit = (known.balance(account_id) + already_taken).max(already_taken);
    let is_affordable = loan.is_owed() || origin.is_none() || centavos <= limit;
    assert_eq!(result.is_ok(), is_affordable, "{loan:?} {centavos} {limit}");
    if result.is_err() {
        return;
    }
    if let Some(origin) = origin {
        let change = if loan.is_owed() { centavos } else { -centavos };
        known.entries[origin].changes = vec![(account_id, change)];
    }
    let loan = &mut known.loans[index];
    if loan.kind == "installment" {
        loan.total = centavos * count.unwrap();
        loan.paid = centavos * paid_before;
        loan.regular = Some(centavos);
    } else {
        loan.total = centavos;
        loan.regular = count.map(|count| centavos / count);
    }
}

/// SC-003
#[test]
fn balances_and_loans_are_exact_after_every_one_of_1000_random_changes() {
    let folder = TempDir::new().unwrap();
    let mut app = TestApp::open(folder.path());
    app.get_overview(1);
    for id in ACCOUNT_IDS {
        insert_account(folder.path(), &format!("Account {id}"), "bank");
    }
    let mut known = Known::default();
    let mut random = Random(6);

    for change in 0..1_000 {
        match random.below(12) {
            0..=3 => change_entries(&app, &mut known, &mut random),
            4 => delete_entry(&app, &mut known, &mut random),
            5 => add_loan(&app, &mut known, &mut random),
            6 => delete_payment(&app, &mut known, &mut random),
            7 => change_loan(&app, &mut known, &mut random),
            _ => add_payment(&app, &mut known, &mut random),
        }
        known.check(&app, change);
        if change % 100 == 99 {
            app = TestApp::open(folder.path());
            known.check(&app, change);
        }
    }
    let paid = known.loans.iter().filter(|loan| loan.left() == 0).count();
    println!("{} loans, of which {paid} are paid", known.loans.len());
    assert!(paid > 10 && known.loans.len() > paid);
}
