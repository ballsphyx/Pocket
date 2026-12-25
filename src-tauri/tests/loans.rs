//! Adding, changing, and looking at loans (006 FR-003 to FR-012, FR-018, FR-030 to FR-037).

mod common;

use std::path::Path;

use common::{
    ACCOUNT_ID, OPENING_CENTAVOS, TestApp, borrowed_input, day_from_today, expense_input,
    insert_account, insert_loan, insert_loan_entry, installment_input, lent_input, today,
};
use rusqlite::Connection;
use serde_json::{Value, json};
use tempfile::TempDir;

/// Makes every such change to the table fail until the returned statement is run.
fn refuse_changes(folder: &Path, kind: &str, table: &str) -> impl FnOnce() {
    let file = folder.join("pocket.db");
    Connection::open(&file)
        .unwrap()
        .execute_batch(&format!(
            "CREATE TRIGGER refuse BEFORE {kind} ON {table}
             BEGIN SELECT RAISE(ABORT, 'refused by the test'); END"
        ))
        .unwrap();
    move || {
        Connection::open(file)
            .unwrap()
            .execute_batch("DROP TRIGGER refuse")
            .unwrap();
    }
}

fn select<const N: usize>(loan: &Value, fields: [&str; N]) -> [Value; N] {
    fields.map(|field| loan[field].clone())
}

#[test]
fn an_installment_loan_is_kept_with_everything_that_was_entered() {
    let folder = TempDir::new().unwrap();
    // It works without any account
    let app = TestApp::open(folder.path());

    let loan = app
        .create_loan(installment_input(json!({ "paidBeforeCount": "3" })))
        .unwrap();

    assert_eq!(
        loan,
        json!({
            "id": 1,
            "kind": "installment",
            "name": "Home Credit",
            "amountCentavos": 150_000,
            "accountId": null,
            "date": null,
            "changedBalance": false,
            "paymentCount": 12,
            "paidCount": 3,
            "paidBeforeCount": 3,
            "interval": "monthly",
            "totalCentavos": 1_800_000,
            "paidCentavos": 450_000,
            "leftCentavos": 1_350_000,
            "status": if today().as_str() > "2027-01-15" { "overdue" } else { "open" },
            "nextDueDate": "2027-01-15",
            "nextPaymentCentavos": 150_000,
            "hasPayments": false,
            "budgetCategory": { "key": "loan-1", "label": "Home Credit" },
            "undoneChanges": [],
        })
    );
    let overview = app.get_overview(10);
    assert_eq!(overview["loans"], json!([loan]));
    assert_eq!(overview["entries"], json!([]));
    assert_eq!(overview["balanceCentavos"], 0);

    drop(app);
    assert_eq!(TestApp::open(folder.path()).get_overview(10), overview);
}

#[test]
fn every_interval_is_kept() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());

    for interval in ["daily", "weekly", "monthly", "yearly"] {
        let loan = app
            .create_loan(installment_input(json!({ "interval": interval })))
            .unwrap();
        assert_eq!(app.find_loan(&loan["id"])["interval"], interval);
    }
}

#[test]
fn two_loans_can_have_the_same_name() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());

    let first = app.create_loan(installment_input(json!({}))).unwrap();
    let second = app.create_loan(installment_input(json!({}))).unwrap();

    assert_eq!(first["budgetCategory"]["label"], "Home Credit");
    assert_eq!(
        second["budgetCategory"]["label"],
        "Home Credit (₱18,000.00, no. 2)"
    );
    assert_eq!(app.get_overview(1)["loans"].as_array().unwrap().len(), 2);
}

#[test]
fn borrowing_and_lending_today_change_the_balance_and_are_listed() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());

    let borrowed = app.create_loan(borrowed_input(json!({}))).unwrap();
    assert_eq!(
        app.read_account_balance(ACCOUNT_ID),
        OPENING_CENTAVOS + 300_000
    );
    let lent = app.create_loan(lent_input(json!({}))).unwrap();
    assert_eq!(
        app.read_account_balance(ACCOUNT_ID),
        OPENING_CENTAVOS + 300_000 - 50_000
    );

    assert_eq!(
        select(&borrowed, ["changedBalance", "undoneChanges"]),
        [
            json!(true),
            json!([{ "accountId": ACCOUNT_ID, "centavos": -300_000 }])
        ]
    );
    assert_eq!(
        select(&lent, ["changedBalance", "budgetCategory", "date"]),
        [json!(true), json!(null), json!(today())]
    );
    let overview = app.get_overview(10);
    for list in ["entries", "recentlyAdded"] {
        let entries = overview[list].as_array().unwrap();
        assert_eq!(entries.len(), 3, "{list}");
        assert_eq!(
            select(&entries[0], ["entryType", "amountCentavos", "loanId"]),
            [json!("lending"), json!(50_000), lent["id"].clone()]
        );
        assert_eq!(
            select(&entries[1], ["entryType", "amountCentavos", "loanId"]),
            [json!("borrowing"), json!(300_000), borrowed["id"].clone()]
        );
        for entry in &entries[..2] {
            let occurred_at = entry["occurredAt"].as_str().unwrap();
            assert!(occurred_at.starts_with(&today()), "{occurred_at}");
            assert_eq!(occurred_at.len(), "2026-12-24T18:30".len());
        }
    }
}

#[test]
fn borrowing_and_lending_earlier_change_nothing_but_the_list_of_loans() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let earlier = json!({ "date": day_from_today(-1), "amount": "999,999,999.99" });

    for input in [
        borrowed_input(earlier.clone()),
        // The account has nothing, but it does not have to
        lent_input(earlier),
    ] {
        let loan = app.create_loan(input).unwrap();
        assert_eq!(
            select(&loan, ["changedBalance", "undoneChanges"]),
            [json!(false), json!([])]
        );
    }

    let overview = app.get_overview(10);
    assert_eq!(overview["balanceCentavos"], 0);
    assert_eq!(overview["entries"], json!([]));
    assert_eq!(overview["recentlyAdded"], json!([]));
    assert_eq!(overview["loans"].as_array().unwrap().len(), 2);
}

#[test]
fn a_loan_that_is_refused_or_cannot_be_stored_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let empty_id = insert_account(folder.path(), "GCash", "eWallet");
    let before = app.get_overview(10);

    for (input, field) in [
        (
            installment_input(json!({ "paymentCount": "0" })),
            "paymentCount",
        ),
        (borrowed_input(json!({ "accountId": 99 })), "account"),
        (borrowed_input(json!({ "date": day_from_today(2) })), "date"),
        (lent_input(json!({ "amount": "1,000.01" })), "balance"),
        (lent_input(json!({ "accountId": empty_id })), "account"),
    ] {
        let error = app.create_loan(input).unwrap_err();
        assert_eq!(error["kind"], "validation");
        assert_eq!(error["fields"].as_array().unwrap().len(), 1, "{error}");
        assert_eq!(error["fields"][0]["field"], field);
    }
    for table in ["loans", "entries"] {
        let allow_changes = refuse_changes(folder.path(), "INSERT", table);
        for input in [borrowed_input(json!({})), lent_input(json!({}))] {
            assert_eq!(app.create_loan(input).unwrap_err()["kind"], "storage");
        }
        allow_changes();
    }

    assert_eq!(app.get_overview(10), before);
}

fn due_date(number: u32, date: String, amount_centavos: i64, status: &str) -> Value {
    json!({ "number": number, "date": date, "amountCentavos": amount_centavos, "status": status })
}

/// FR-032 to FR-034
#[test]
fn the_details_of_an_uneven_loan_have_every_due_date_and_everything_recorded() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let id = app
        .create_loan(borrowed_input(json!({
            "amount": "1,000",
            "isScheduled": true,
            "paymentCount": "3",
            "interval": "weekly",
        })))
        .unwrap()["id"]
        .clone();
    app.pay(&id, ACCOUNT_ID, "").unwrap();

    let details = app.get_loan_details(&id);
    assert_eq!(details["loan"], app.find_loan(&id));
    assert_eq!(
        details["dueDates"],
        json!([
            due_date(1, day_from_today(7), 33_333, "paid"),
            due_date(2, day_from_today(14), 33_333, "unpaid"),
            due_date(3, day_from_today(21), 33_334, "unpaid"),
        ])
    );
    // The oldest entry is income, which has nothing to do with the loan
    let entries = app.get_overview(10)["entries"].clone();
    assert_eq!(entries.as_array().unwrap().len(), 3);
    assert_eq!(details["history"], json!([entries[0], entries[1]]));

    for _ in 0..2 {
        app.pay(&id, ACCOUNT_ID, "").unwrap();
    }
    let details = app.get_loan_details(&id);
    assert_eq!(details["loan"]["status"], "paid");
    assert_eq!(
        details["dueDates"][2],
        due_date(3, day_from_today(21), 33_334, "paid")
    );
    assert_eq!(details["history"].as_array().unwrap().len(), 4);
}

#[test]
fn payments_already_made_are_counted_but_are_no_due_dates() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let id = app
        .create_loan(installment_input(json!({
            "paymentCount": "5",
            "paidBeforeCount": "3",
            "nextDueDate": day_from_today(-1),
            "interval": "weekly",
        })))
        .unwrap()["id"]
        .clone();

    let details = app.get_loan_details(&id);
    assert_eq!(
        details["dueDates"],
        json!([
            due_date(4, day_from_today(-1), 150_000, "overdue"),
            due_date(5, day_from_today(6), 150_000, "unpaid"),
        ])
    );
    assert_eq!(details["history"], json!([]));
}

#[test]
fn the_history_has_only_what_changed_a_balance_with_the_latest_first() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let lent = app.create_loan(lent_input(json!({}))).unwrap()["id"].clone();
    let lent_earlier = app
        .create_loan(lent_input(json!({ "date": day_from_today(-1) })))
        .unwrap()["id"]
        .clone();
    let repay = |loan_id: &Value, occurred_at: &str| {
        let loan_id = loan_id.as_i64().unwrap();
        insert_loan_entry(
            folder.path(),
            "repayment",
            loan_id,
            ACCOUNT_ID,
            100,
            occurred_at,
        )
    };
    let ids_of = |details: &Value| -> Vec<Value> {
        let history = details["history"].as_array().unwrap();
        history.iter().map(|entry| entry["id"].clone()).collect()
    };

    assert_eq!(app.get_loan_details(&lent_earlier)["history"], json!([]));
    let later = repay(&lent, "2020-01-02T08:00");
    let earlier = repay(&lent, "2020-01-01T08:00");
    let same_time = repay(&lent, "2020-01-01T08:00");
    let other_loan = repay(&lent_earlier, "2020-01-01T08:00");

    let details = app.get_loan_details(&lent);
    assert_eq!(details["dueDates"], json!([]));
    assert_eq!(details["history"][0]["entryType"], "lending");
    assert_eq!(
        ids_of(&details)[1..],
        [json!(later), json!(same_time), json!(earlier)]
    );
    assert_eq!(
        ids_of(&app.get_loan_details(&lent_earlier)),
        [json!(other_loan)]
    );
}

#[test]
fn no_details_are_given_for_no_loan_and_for_one_that_is_gone() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    app.create_loan(installment_input(json!({}))).unwrap();

    assert_eq!(app.get_loan_details(&json!(null)), json!(null));
    assert_eq!(app.get_loan_details(&json!(99)), json!(null));
}

#[test]
fn the_longest_schedule_has_every_due_date() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    let id = app
        .create_loan(installment_input(json!({
            "paymentCount": "3650",
            "nextDueDate": today(),
            "interval": "daily",
        })))
        .unwrap()["id"]
        .clone();

    let details = app.get_loan_details(&id);
    let due_dates = details["dueDates"].as_array().unwrap();
    assert_eq!(due_dates.len(), 3_650);
    assert_eq!(
        due_dates[3_649],
        due_date(3_650, day_from_today(3_649), 150_000, "unpaid")
    );
}

#[test]
fn the_preview_works_without_a_database() {
    let folder = TempDir::new().unwrap();
    let file = folder.path().join("no-folder");
    std::fs::write(&file, "in the way").unwrap();
    let app = TestApp::open(&file);

    assert_eq!(
        app.preview_loan(installment_input(json!({}))).unwrap(),
        json!({
            "totalCentavos": 1_800_000,
            "paymentCentavos": 150_000,
            "lastPaymentCentavos": null,
        })
    );
    assert_eq!(
        app.preview_loan(borrowed_input(json!({ "amount": "" })))
            .unwrap(),
        json!({ "totalCentavos": null, "paymentCentavos": null, "lastPaymentCentavos": null })
    );
}

/// The change of one balance, as `undoneChanges` has it.
fn change(account_id: i64, centavos: i64) -> Value {
    json!({ "accountId": account_id, "centavos": centavos })
}

/// Opens the app with "Wallet", which has ₱1,000.00, and "GCash", which is empty.
fn open_with_two_accounts(folder: &Path) -> (TestApp, i64) {
    let app = TestApp::open_with_money(folder);
    let gcash = insert_account(folder, "GCash", "eWallet");
    (app, gcash)
}

/// FR-036
#[test]
fn everything_about_an_installment_loan_without_payments_can_be_changed() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    let id = app.create_loan(installment_input(json!({}))).unwrap()["id"].clone();

    let updated = app
        .update_loan(
            &id,
            installment_input(json!({
                "name": " Shopee ",
                "amount": "250.50",
                "paymentCount": "4",
                "paidBeforeCount": "1",
                "nextDueDate": "2099-02-01",
                "interval": "weekly",
            })),
        )
        .unwrap();

    assert_eq!(updated["id"], id);
    assert_eq!(
        select(
            &updated,
            [
                "name",
                "amountCentavos",
                "paymentCount",
                "paidCount",
                "nextDueDate",
                "interval",
                "totalCentavos",
                "leftCentavos",
            ]
        ),
        [
            json!("Shopee"),
            json!(25_050),
            json!(4),
            json!(1),
            json!("2099-02-01"),
            json!("weekly"),
            json!(100_200),
            json!(75_150),
        ]
    );
    let overview = app.get_overview(1);
    assert_eq!(overview["loans"], json!([updated]));
    drop(app);
    assert_eq!(TestApp::open(folder.path()).get_overview(1), overview);
}

#[test]
fn the_kind_of_a_saved_loan_never_changes() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let borrowed = app.create_loan(borrowed_input(json!({}))).unwrap();

    let updated = app
        .update_loan(&borrowed["id"], lent_input(json!({ "amount": "3,000" })))
        .unwrap();

    assert_eq!(updated["kind"], "borrowed");
    assert_eq!(
        app.read_account_balance(ACCOUNT_ID),
        OPENING_CENTAVOS + 300_000
    );
}

#[test]
fn the_balances_follow_an_edited_personal_loan() {
    let folder = TempDir::new().unwrap();
    let (app, gcash) = open_with_two_accounts(folder.path());
    let balances = || [ACCOUNT_ID, gcash].map(|id| app.read_account_balance(id));

    let borrowed = &app.create_loan(borrowed_input(json!({}))).unwrap()["id"];
    app.update_loan(borrowed, borrowed_input(json!({ "amount": "2,500" })))
        .unwrap();
    assert_eq!(balances(), [OPENING_CENTAVOS + 250_000, 0]);
    let moved = app
        .update_loan(
            borrowed,
            borrowed_input(json!({
                "amount": "2,500", "accountId": gcash,
                "isScheduled": true, "paymentCount": "3", "interval": "daily",
            })),
        )
        .unwrap();
    assert_eq!(balances(), [OPENING_CENTAVOS, 250_000]);
    assert_eq!(moved["paymentCount"], 3);
    assert_eq!(moved["undoneChanges"], json!([change(gcash, -250_000)]));
    let unscheduled = app
        .update_loan(
            borrowed,
            borrowed_input(json!({ "amount": "2,500", "accountId": gcash })),
        )
        .unwrap();
    assert_eq!(unscheduled["paymentCount"], json!(null));

    let lent = &app.create_loan(lent_input(json!({}))).unwrap()["id"];
    app.update_loan(
        lent,
        lent_input(json!({ "amount": "700", "accountId": gcash })),
    )
    .unwrap();
    assert_eq!(balances(), [OPENING_CENTAVOS, 180_000]);
    // Still one entry for each loan, which the lists show with its new values
    assert_eq!(app.get_overview(10)["entries"].as_array().unwrap().len(), 3);
}

/// The table under "Behavior" in contracts/ui.md
#[test]
fn whether_a_loan_changes_a_balance_is_only_decided_again_with_another_date() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let earlier = day_from_today(-3);
    let edit = |id: &Value, date: &str, opened_on: &str| {
        let input = borrowed_input(json!({ "amount": "10", "date": date, "openedOn": opened_on }));
        let loan = app.update_loan(id, input).unwrap();
        let changed = loan["changedBalance"].as_bool().unwrap();
        let balance = OPENING_CENTAVOS + if changed { 1_000 } else { 0 };
        assert_eq!(app.read_account_balance(ACCOUNT_ID), balance);
        assert_eq!(loan["date"], date);
        changed
    };

    // It changed the balance on an earlier day, and is only edited now
    let kind = format!("{ACCOUNT_ID}, '{earlier}', NULL, 0, NULL, NULL");
    let changed = insert_loan(folder.path(), "borrowed", "Ana", 300_000, &kind);
    let at = format!("{earlier}T09:30");
    insert_loan_entry(
        folder.path(),
        "borrowing",
        changed,
        ACCOUNT_ID,
        300_000,
        &at,
    );
    let changed = json!(changed);
    assert!(edit(&changed, &earlier, &today()));
    let entry = &app.get_overview(1)["entries"][0];
    assert_eq!(entry["amountCentavos"], 1_000);
    assert_eq!(entry["occurredAt"], at);
    assert!(edit(&changed, &today(), &today()));
    assert!(!edit(&changed, &day_from_today(-1), &today()));

    // Now it is one that did not change the balance
    assert!(!edit(&changed, &day_from_today(-1), &today()));
    // Its own date stays the same loan, even in a form that was opened on that day
    assert!(!edit(&changed, &day_from_today(-1), &day_from_today(-1)));
    assert!(!edit(&changed, &day_from_today(-2), &today()));
    assert!(edit(&changed, &today(), &today()));
}

/// FR-019
#[test]
fn an_edited_lent_loan_can_take_what_the_account_has_without_it() {
    let folder = TempDir::new().unwrap();
    let (app, gcash) = open_with_two_accounts(folder.path());
    let lent = &app.create_loan(lent_input(json!({}))).unwrap()["id"];
    let edit = |amount: &str, account_id: i64| {
        app.update_loan(
            lent,
            lent_input(json!({ "amount": amount, "accountId": account_id })),
        )
    };

    edit("1,000", ACCOUNT_ID).unwrap();
    assert_eq!(app.read_account_balance(ACCOUNT_ID), 0);
    let error = edit("1,000.01", ACCOUNT_ID).unwrap_err();
    assert_eq!(error["fields"][0]["field"], "balance");
    assert_eq!(
        error["fields"][0]["message"],
        "This is more than the account has. Enter ₱1,000.00 or less, or choose another account."
    );
    let error = edit("1", gcash).unwrap_err();
    assert_eq!(error["fields"][0]["field"], "account");

    // What it already takes is always accepted again, even when the money is gone
    let opening = &app.get_overview(10)["entries"][1]["id"];
    app.delete_entry(opening).unwrap();
    assert_eq!(app.read_account_balance(ACCOUNT_ID), -100_000);
    edit("1,000", ACCOUNT_ID).unwrap();
    edit("999", ACCOUNT_ID).unwrap();
    assert_eq!(app.read_account_balance(ACCOUNT_ID), -99_900);
}

/// FR-036
#[test]
fn a_loan_with_payments_can_only_be_renamed() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let first = app
        .create_loan(borrowed_input(json!({ "amount": "10" })))
        .unwrap();
    let id = &first["id"];
    // Another window records it while the form is open
    TestApp::open(folder.path())
        .pay(id, ACCOUNT_ID, "1")
        .unwrap();
    let before = app.get_overview(10);

    for input in [
        borrowed_input(json!({ "amount": "20" })),
        borrowed_input(json!({ "amount": "10", "name": "Anna" })),
        // Not even what is wrong with the values matters
        borrowed_input(json!({ "amount": "" })),
    ] {
        assert_eq!(
            app.update_loan(id, input).unwrap_err(),
            json!({
                "kind": "inUse",
                "message": "This loan has payments. Delete them before you change anything but its name.",
            })
        );
    }
    assert_eq!(app.get_overview(10), before);

    let renamed = app.rename_loan(id, "  Anna ").unwrap();
    assert_eq!(renamed["name"], "Anna");
    assert_eq!(renamed["budgetCategory"]["label"], "Anna's debt");
    assert_eq!(app.find_loan(id), renamed);
    assert_eq!(renamed["leftCentavos"], 900);
    let after = app.get_overview(10);
    for same in ["entries", "accounts", "balanceCentavos"] {
        assert_eq!(after[same], before[same]);
    }

    for (name, message) in [
        (" ".to_owned(), "Enter a name."),
        (
            "a".repeat(51),
            "Shorten the name to 50 characters or fewer.",
        ),
    ] {
        let error = app.rename_loan(id, &name).unwrap_err();
        assert_eq!(error["fields"][0]["field"], "name");
        assert_eq!(error["fields"][0]["message"], message);
    }
    assert_eq!(app.get_overview(10), after);
}

/// FR-038
#[test]
fn deleting_a_loan_changes_balances_by_exactly_what_it_says_before() {
    let folder = TempDir::new().unwrap();
    let (app, gcash) = open_with_two_accounts(folder.path());
    let balances = || [ACCOUNT_ID, gcash].map(|id| app.read_account_balance(id));
    let before = app.get_overview(10);
    let earlier = day_from_today(-1);

    for (input, account_id, amounts, undone) in [
        (
            borrowed_input(json!({})),
            0,
            vec![],
            vec![change(ACCOUNT_ID, -300_000)],
        ),
        (
            borrowed_input(json!({ "accountId": gcash })),
            ACCOUNT_ID,
            vec!["100", "50"],
            vec![change(ACCOUNT_ID, 15_000), change(gcash, -300_000)],
        ),
        (
            lent_input(json!({})),
            gcash,
            vec!["500"],
            vec![change(ACCOUNT_ID, 50_000), change(gcash, -50_000)],
        ),
        (
            borrowed_input(json!({ "date": earlier })),
            0,
            vec![],
            vec![],
        ),
        (
            installment_input(json!({ "amount": "10", "paidBeforeCount": "11" })),
            ACCOUNT_ID,
            vec![""],
            vec![change(ACCOUNT_ID, 1_000)],
        ),
    ] {
        let id = &app.create_loan(input).unwrap()["id"];
        for amount in amounts {
            app.pay(id, account_id, amount).unwrap();
        }
        assert_eq!(app.find_loan(id)["undoneChanges"], json!(undone));
        let shown = balances();

        assert_eq!(app.delete_loan(id), Ok(json!(null)));

        let [wallet, other] = balances();
        let undone_in = |account_id: i64| -> i64 {
            let changes = undone
                .iter()
                .filter(|change| change["accountId"] == account_id);
            changes
                .map(|change| change["centavos"].as_i64().unwrap())
                .sum()
        };
        assert_eq!(
            [wallet, other],
            [
                shown[0] + undone_in(ACCOUNT_ID),
                shown[1] + undone_in(gcash)
            ]
        );
        assert_eq!(app.get_overview(10), before);
        assert_eq!(app.get_loan_details(id), json!(null));
    }
}

#[test]
fn a_loan_can_be_deleted_when_its_money_is_already_spent() {
    let folder = TempDir::new().unwrap();
    let (app, gcash) = open_with_two_accounts(folder.path());
    let id = &app
        .create_loan(borrowed_input(json!({ "accountId": gcash })))
        .unwrap()["id"];
    app.create_entry(expense_input(json!({ "amount": "1", "accountId": gcash })))
        .unwrap();

    app.delete_loan(id).unwrap();

    assert_eq!(app.read_account_balance(gcash), -100);
}

#[test]
fn a_loan_that_is_gone_is_not_found() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let id = &app.create_loan(borrowed_input(json!({}))).unwrap()["id"];
    app.delete_loan(id).unwrap();
    let before = app.get_overview(10);

    for result in [
        app.update_loan(id, borrowed_input(json!({}))),
        app.rename_loan(id, "Anna"),
        app.delete_loan(id),
    ] {
        assert_eq!(
            result.unwrap_err(),
            json!({ "kind": "notFound", "message": "This loan no longer exists." })
        );
    }
    assert_eq!(app.get_overview(10), before);
}

#[test]
fn an_edit_or_deletion_that_is_refused_or_cannot_be_stored_changes_nothing() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_money(folder.path());
    let id = &app.create_loan(borrowed_input(json!({}))).unwrap()["id"];
    let before = app.get_overview(10);

    let error = app
        .update_loan(
            id,
            borrowed_input(json!({ "amount": "0", "name": "", "date": day_from_today(2) })),
        )
        .unwrap_err();
    let fields = error["fields"].as_array().unwrap();
    assert_eq!(
        fields
            .iter()
            .map(|field| field["field"].clone())
            .collect::<Vec<_>>(),
        ["amount", "name", "date"]
    );
    for (kind, table) in [
        ("UPDATE", "loans"),
        ("UPDATE", "entries"),
        ("DELETE", "entries"),
        ("DELETE", "loans"),
    ] {
        let allow_changes = refuse_changes(folder.path(), kind, table);
        let result = match (kind, table) {
            ("UPDATE", "loans") => {
                assert_eq!(app.rename_loan(id, "Anna").unwrap_err()["kind"], "storage");
                app.update_loan(id, borrowed_input(json!({ "amount": "1" })))
            }
            ("UPDATE", _) => app.update_loan(id, borrowed_input(json!({ "amount": "1" }))),
            ("DELETE", "entries") => app.update_loan(
                id,
                borrowed_input(json!({ "amount": "1", "date": day_from_today(-1) })),
            ),
            _ => app.delete_loan(id),
        };
        assert_eq!(result.unwrap_err()["kind"], "storage", "{kind} {table}");
        allow_changes();
        assert_eq!(app.get_overview(10), before, "{kind} {table}");
    }
}
