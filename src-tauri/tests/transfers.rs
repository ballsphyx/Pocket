//! Moving money between accounts through the commands.

mod common;

use std::collections::BTreeMap;

use common::{TestApp, expense_input, insert_account, write_balance};
use rusqlite::{Connection, params};
use serde_json::{Value, json};
use tempfile::TempDir;

/// The form's values for a transfer of ₱1,000.00, with some of them replaced.
fn transfer_input(from: i64, to: i64, replacements: Value) -> Value {
    let mut input = expense_input(json!({
        "entryType": "transfer",
        "amount": "1,000",
        "category": null,
        "accountId": from,
        "toAccountId": to,
    }));
    for (field, value) in replacements.as_object().unwrap() {
        input[field] = value.clone();
    }
    input
}

struct TwoAccounts {
    folder: TempDir,
    app: TestApp,
    wallet: i64,
    bpi: i64,
}

impl TwoAccounts {
    /// "Wallet" with ₱200.00 and "BPI" with ₱5,000.00.
    fn open() -> Self {
        let folder = TempDir::new().unwrap();
        let app = TestApp::open(folder.path());
        app.get_overview(1);
        let wallet = insert_account(folder.path(), "Wallet", "cash");
        let bpi = insert_account(folder.path(), "BPI", "bank");
        for (account_id, amount) in [(wallet, "200"), (bpi, "5,000")] {
            app.create_entry(expense_input(json!({
                "entryType": "income",
                "category": "salary",
                "amount": amount,
                "accountId": account_id,
                "date": "2026-01-01",
                "time": "08:00",
            })))
            .unwrap();
        }
        Self {
            folder,
            app,
            wallet,
            bpi,
        }
    }

    /// The balances of "Wallet" and "BPI", and the Total Balance.
    fn balances(&self) -> (i64, i64, i64) {
        read_balances(&self.app, self.wallet, self.bpi)
    }
}

fn read_balances(app: &TestApp, wallet: i64, bpi: i64) -> (i64, i64, i64) {
    (
        app.read_account_balance(wallet),
        app.read_account_balance(bpi),
        app.get_overview(1)["balanceCentavos"].as_i64().unwrap(),
    )
}

#[test]
fn a_transfer_changes_both_balances_and_not_the_total() {
    let accounts = TwoAccounts::open();

    let transfer = accounts
        .app
        .create_entry(transfer_input(
            accounts.bpi,
            accounts.wallet,
            // A category is not part of a transfer
            json!({ "category": "food", "note": " For the week ", "date": "2026-01-02", "time": "09:00" }),
        ))
        .unwrap();

    assert_eq!(
        transfer,
        json!({
            "id": 3,
            "entryType": "transfer",
            "amountCentavos": 100_000,
            "category": null,
            "accountId": accounts.bpi,
            "toAccountId": accounts.wallet,
            "note": "For the week",
            "occurredAt": "2026-01-02T09:00",
        })
    );
    assert_eq!(accounts.balances(), (120_000, 400_000, 520_000));

    let TwoAccounts {
        folder,
        app,
        wallet,
        bpi,
    } = accounts;
    let before = app.get_overview(10);
    drop(app);
    let app = TestApp::open(folder.path());
    assert_eq!(app.get_overview(10), before);
    assert_eq!(
        read_balances(&app, wallet, bpi),
        (120_000, 400_000, 520_000)
    );
}

#[test]
fn a_transfer_can_take_everything_an_account_has_but_no_more() {
    let accounts = TwoAccounts::open();
    let (app, wallet, bpi) = (&accounts.app, accounts.wallet, accounts.bpi);
    let transfer =
        |amount: &str| app.create_entry(transfer_input(wallet, bpi, json!({ "amount": amount })));
    let refused = |field: &str, message: &str| {
        Err(json!({
            "kind": "validation",
            "fields": [{ "field": field, "message": message }],
        }))
    };

    assert_eq!(
        transfer("200.01"),
        refused(
            "balance",
            "This is more than the account has. Enter ₱200.00 or less, or choose another account."
        )
    );
    assert_eq!(accounts.balances(), (20_000, 500_000, 520_000));

    transfer("200").unwrap();
    assert_eq!(accounts.balances(), (0, 520_000, 520_000));

    assert_eq!(
        transfer("0.01"),
        refused(
            "account",
            "This account is empty. Choose another one, or log income to it first."
        )
    );
    assert_eq!(accounts.balances(), (0, 520_000, 520_000));

    // An empty account can still get money
    app.create_entry(transfer_input(bpi, wallet, json!({})))
        .unwrap();
    assert_eq!(accounts.balances(), (100_000, 420_000, 520_000));
}

#[test]
fn editing_every_field_and_deleting_correct_both_balances() {
    let accounts = TwoAccounts::open();
    let (app, wallet, bpi) = (&accounts.app, accounts.wallet, accounts.bpi);
    let id = &app
        .create_entry(transfer_input(bpi, wallet, json!({})))
        .unwrap()["id"];

    let edited = app
        .update_entry(id, transfer_input(bpi, wallet, json!({ "amount": "100" })))
        .unwrap();
    assert_eq!(edited["amountCentavos"], 10_000);
    assert_eq!(accounts.balances(), (30_000, 490_000, 520_000));

    let edited = app
        .update_entry(
            id,
            transfer_input(
                wallet,
                bpi,
                json!({ "amount": "50", "note": "Back", "date": "2026-01-03", "time": "10:00" }),
            ),
        )
        .unwrap();
    assert_eq!(
        edited,
        json!({
            "id": id,
            "entryType": "transfer",
            "amountCentavos": 5_000,
            "category": null,
            "accountId": wallet,
            "toAccountId": bpi,
            "note": "Back",
            "occurredAt": "2026-01-03T10:00",
        })
    );
    assert_eq!(accounts.balances(), (15_000, 505_000, 520_000));
    assert_eq!(app.get_overview(1)["entries"][0], edited);

    app.delete_entry(id).unwrap();
    assert_eq!(accounts.balances(), (20_000, 500_000, 520_000));
}

#[test]
fn both_lists_hold_transfers_and_entries_together_in_order() {
    let accounts = TwoAccounts::open();
    let (app, wallet, bpi) = (&accounts.app, accounts.wallet, accounts.bpi);
    // Added in another order than they happened
    app.create_entry(transfer_input(
        bpi,
        wallet,
        json!({ "date": "2026-02-02", "time": "09:00" }),
    ))
    .unwrap();
    app.create_entry(expense_input(
        json!({ "date": "2026-02-01", "time": "20:00" }),
    ))
    .unwrap();
    app.create_entry(expense_input(json!({
        "entryType": "income", "category": "gifts", "date": "2026-02-02", "time": "10:00",
    })))
    .unwrap();

    assert_eq!(
        app.list_entries(3, "entryType"),
        ["income", "transfer", "expense"]
    );
    let recent: Vec<Value> = app.get_overview(1)["recentlyAdded"]
        .as_array()
        .unwrap()
        .iter()
        .map(|entry| entry["id"].clone())
        .collect();
    assert_eq!(recent, [5, 4, 3, 2, 1]);
}

#[test]
fn the_lists_count_transfers_and_entries_together() {
    let accounts = TwoAccounts::open();
    let (app, wallet, bpi) = (&accounts.app, accounts.wallet, accounts.bpi);
    for _ in 0..4 {
        app.create_entry(transfer_input(bpi, wallet, json!({})))
            .unwrap();
        app.create_entry(expense_input(json!({}))).unwrap();
    }

    // Two for the balances at the start, and eight more
    let all = app.get_overview(10);
    assert_eq!(all["entries"].as_array().unwrap().len(), 10);
    assert_eq!(all["hasMore"], false);
    assert_eq!(app.get_overview(9)["hasMore"], true);

    app.create_entry(transfer_input(bpi, wallet, json!({})))
        .unwrap();

    let overview = app.get_overview(10);
    assert_eq!(overview["hasMore"], true);
    let recent = overview["recentlyAdded"].as_array().unwrap();
    assert_eq!(recent.len(), 10);
    assert_eq!(recent[0]["entryType"], "transfer");
    assert_eq!(recent[9]["id"], 2);
}

#[test]
fn a_refused_change_changes_nothing() {
    let accounts = TwoAccounts::open();
    let (app, wallet, bpi) = (&accounts.app, accounts.wallet, accounts.bpi);
    let transfer = app
        .create_entry(transfer_input(bpi, wallet, json!({})))
        .unwrap();
    let before = app.get_overview(10);

    let refused_fields = |result: Result<Value, Value>| -> Vec<Value> {
        let error = result.unwrap_err();
        assert_eq!(error["kind"], "validation");
        error["fields"]
            .as_array()
            .unwrap()
            .iter()
            .map(|error| error["field"].clone())
            .collect()
    };

    assert_eq!(
        refused_fields(app.create_entry(transfer_input(bpi, bpi, json!({ "amount": "" })))),
        ["amount", "toAccount"]
    );
    assert_eq!(
        refused_fields(app.create_entry(transfer_input(99, wallet, json!({})))),
        ["account"]
    );
    assert_eq!(
        refused_fields(app.update_entry(
            &transfer["id"],
            transfer_input(bpi, wallet, json!({ "toAccountId": null })),
        )),
        ["toAccount"]
    );
    assert_eq!(
        refused_fields(app.update_entry(&transfer["id"], expense_input(json!({})))),
        ["entryType"]
    );
    assert_eq!(
        refused_fields(app.update_entry(&json!(1), transfer_input(bpi, wallet, json!({})))),
        ["entryType"]
    );
    assert_eq!(app.get_overview(10), before);
}

#[test]
fn a_transfer_that_is_gone_can_be_neither_edited_nor_deleted() {
    let accounts = TwoAccounts::open();
    let (app, wallet, bpi) = (&accounts.app, accounts.wallet, accounts.bpi);
    let id = &app
        .create_entry(transfer_input(bpi, wallet, json!({})))
        .unwrap()["id"];
    app.delete_entry(id).unwrap();

    let gone = json!({ "kind": "notFound", "message": "This no longer exists." });
    assert_eq!(
        app.update_entry(id, transfer_input(bpi, wallet, json!({}))),
        Err(gone.clone())
    );
    assert_eq!(app.delete_entry(id), Err(gone));
}

#[test]
fn a_balance_of_11_trillion_pesos_is_exact() {
    let folder = TempDir::new().unwrap();
    let app = TestApp::open_with_account(folder.path());
    let connection = Connection::open(folder.path().join("pocket.db")).unwrap();
    // 11,000 entries of the largest amount are one centavo each short of ₱1,000,000,000.00
    connection
        .execute(
            "WITH RECURSIVE numbers (number) AS (
                 SELECT 1 UNION ALL SELECT number + 1 FROM numbers WHERE number < 11001
             )
             INSERT INTO entries (entry_type, amount_centavos, account_id, category, occurred_at)
             SELECT 'income', iif(number = 11001, 11000, 99999999999), ?1, 'salary',
                    '2026-01-01T08:00'
             FROM numbers",
            params![common::ACCOUNT_ID],
        )
        .unwrap();

    let overview = app.get_overview(1);

    assert_eq!(
        overview["accounts"][0]["balanceCentavos"],
        1_100_000_000_000_000_i64
    );
    assert_eq!(overview["balanceCentavos"], 1_100_000_000_000_000_i64);
}

/// A small generator (xorshift64), so that a failing run can be repeated.
struct Random(u64);

impl Random {
    fn below(&mut self, limit: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % limit
    }

    fn pick<'a, T>(&mut self, values: &'a [T]) -> &'a T {
        &values[self.below(values.len() as u64) as usize]
    }
}

/// What the test itself knows about a saved entry, transfer, or balance adjustment.
struct Movement {
    is_transfer: bool,
    is_adjustment: bool,
    /// The centavos that each account gains or loses.
    changes: Vec<(i64, i64)>,
}

fn random_input(random: &mut Random, is_transfer: bool, account_ids: &[i64]) -> (Value, Movement) {
    let centavos = 1 + random.below(99_999_999_999) as i64;
    let amount = format!("{}.{:02}", centavos / 100, centavos % 100);
    let account_id = *random.pick(account_ids);

    let (input, changes) = if is_transfer {
        let others: Vec<i64> = account_ids
            .iter()
            .copied()
            .filter(|id| *id != account_id)
            .collect();
        let to_account_id = *random.pick(&others);
        (
            transfer_input(account_id, to_account_id, json!({ "amount": amount })),
            vec![(account_id, -centavos), (to_account_id, centavos)],
        )
    } else {
        let (entry_type, category, change) = *random.pick(&[
            ("income", "salary", centavos),
            ("expense", "food", -centavos),
        ]);
        let input = expense_input(json!({
            "entryType": entry_type,
            "category": category,
            "amount": amount,
            "accountId": account_id,
        }));
        (input, vec![(account_id, change)])
    };
    (
        input,
        Movement {
            is_transfer,
            is_adjustment: false,
            changes,
        },
    )
}

fn add_up_balance(saved: &BTreeMap<i64, Movement>, account_id: i64) -> i64 {
    saved
        .values()
        .flat_map(|movement| &movement.changes)
        .filter(|(id, _)| *id == account_id)
        .map(|(_, centavos)| centavos)
        .sum()
}

/// The field that has to be refused because the account does not have enough, if any. `saved` is everything
/// but the entry that is edited, and `replaced` is that one.
fn find_refused_field(
    saved: &BTreeMap<i64, Movement>,
    replaced: Option<&Movement>,
    wanted: &Movement,
) -> Option<&'static str> {
    let taken_by = |movement: &Movement| {
        movement
            .changes
            .iter()
            .copied()
            .find(|(_, centavos)| *centavos < 0)
    };
    let (account_id, change) = taken_by(wanted)?;
    let is_same_or_less = replaced
        .and_then(taken_by)
        .is_some_and(|(id, replaced)| id == account_id && change >= replaced);
    let balance = add_up_balance(saved, account_id);
    let replaced_from_here = replaced
        .and_then(taken_by)
        .is_some_and(|(id, _)| id == account_id);
    if is_same_or_less || balance + change >= 0 {
        None
    } else if balance <= 0 && !replaced_from_here {
        Some("account")
    } else {
        Some("balance")
    }
}

fn assert_balances(app: &TestApp, saved: &BTreeMap<i64, Movement>, context: &str) {
    let overview = app.get_overview(1);
    let mut total = 0;
    for account in overview["accounts"].as_array().unwrap() {
        let expected = add_up_balance(saved, account["id"].as_i64().unwrap());
        assert_eq!(account["balanceCentavos"], expected, "{context}: {account}");
        total += expected;
    }
    assert_eq!(overview["balanceCentavos"], total, "{context}: the total");
}

/// SC-004 and 004 SC-003: whatever changes, every balance is what the saved entries, transfers, and balance
/// adjustments add up to.
#[test]
fn balances_add_up_after_every_one_of_1000_random_changes() {
    const START_VALUE: u64 = 20_261_223;
    const CHANGE_COUNT: usize = 1_000;

    let folder = TempDir::new().unwrap();
    let app = TestApp::open(folder.path());
    app.get_overview(1);
    let account_ids = ["Wallet", "GCash", "BPI", "Savings"]
        .map(|name| insert_account(folder.path(), name, "bank"));
    let mut random = Random(START_VALUE);
    let mut saved: BTreeMap<i64, Movement> = BTreeMap::new();
    let mut refused_count = 0;
    let mut changed_balance_count = 0;
    let mut deleted_adjustment_count = 0;
    let mut assert_refused = |result: Result<Value, Value>, field: &str, context: &str| {
        let error = result.expect_err(context);
        assert_eq!(error["fields"][0]["field"], field, "{context}: {error}");
        assert_eq!(error["fields"].as_array().unwrap().len(), 1, "{context}");
        refused_count += 1;
    };

    for change in 1..=CHANGE_COUNT {
        let context = format!("start value {START_VALUE}, change {change}");
        // More than half of the changes add something, so that there is always more to edit and delete
        let action = random.below(5);
        let ids: Vec<i64> = saved.keys().copied().collect();
        if action == 4 {
            let account_id = *random.pick(&account_ids);
            let shown_centavos = add_up_balance(&saved, account_id);
            // Now and then the balance stays the same
            let centavos = match random.below(8) {
                0 => shown_centavos,
                _ => random.below(100_000_000_000) as i64,
            };
            let account = app
                .edit_account(
                    &json!(account_id),
                    &format!("Account {account_id}"),
                    "bank",
                    &write_balance(centavos),
                    shown_centavos,
                )
                .expect(&context);
            assert_eq!(account["balanceCentavos"], centavos, "{context}");
            if centavos != shown_centavos {
                let added = app.get_overview(1)["recentlyAdded"][0].clone();
                let difference = centavos - shown_centavos;
                assert_eq!(added["amountCentavos"], difference, "{context}");
                saved.insert(
                    added["id"].as_i64().unwrap(),
                    Movement {
                        is_transfer: false,
                        is_adjustment: true,
                        changes: vec![(account_id, difference)],
                    },
                );
                changed_balance_count += 1;
            }
        } else if ids.is_empty() || action < 2 {
            let is_transfer = random.below(2) == 0;
            let (input, movement) = random_input(&mut random, is_transfer, &account_ids);
            let result = app.create_entry(input);
            if let Some(field) = find_refused_field(&saved, None, &movement) {
                assert_refused(result, field, &context);
            } else {
                let entry = result.expect(&context);
                saved.insert(entry["id"].as_i64().unwrap(), movement);
            }
        } else {
            let id = *random.pick(&ids);
            if action == 2 && saved[&id].is_adjustment {
                let (input, _) = random_input(&mut random, false, &account_ids);
                assert_refused(app.update_entry(&json!(id), input), "entryType", &context);
            } else if action == 2 {
                let is_transfer = saved[&id].is_transfer;
                let (input, movement) = random_input(&mut random, is_transfer, &account_ids);
                let result = app.update_entry(&json!(id), input);
                let replaced = saved.remove(&id).unwrap();
                if let Some(field) = find_refused_field(&saved, Some(&replaced), &movement) {
                    assert_refused(result, field, &context);
                    saved.insert(id, replaced);
                } else {
                    result.expect(&context);
                    saved.insert(id, movement);
                }
            } else {
                app.delete_entry(&json!(id)).expect(&context);
                if saved.remove(&id).unwrap().is_adjustment {
                    deleted_adjustment_count += 1;
                }
            }
        }
        assert_balances(&app, &saved, &context);
    }

    assert!(
        (100..CHANGE_COUNT - 100).contains(&refused_count),
        "{refused_count} changes were refused"
    );

    assert!(changed_balance_count > 100, "{changed_balance_count}");
    assert!(deleted_adjustment_count > 20, "{deleted_adjustment_count}");

    drop(app);
    let app = TestApp::open(folder.path());
    assert_balances(
        &app,
        &saved,
        &format!("start value {START_VALUE}, after a restart"),
    );
}
