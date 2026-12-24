# Quickstart: Validate Edited Balances

These steps work once the feature is implemented. Setup, running the app, and the full list of checks are in the
[README](../../README.md).

## Automated checks

```bash
npm run typecheck
npm test
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
npm run test:e2e
```

All must pass on Windows, macOS, and Linux. The end-to-end tests open app windows one at a time.

## Before opening your own entries with this version

This version changes the database without making a copy first, and older versions cannot open it afterwards. For the
checks below, use a separate data folder.

## Manual scenarios

Start with an empty data folder, in a window at least 1000 pixels wide:

```bash
POCKET_DATA_DIR=/path/to/an/empty/folder npm run tauri dev
```

| # | Action | Expected |
|---|---|---|
| 1 | Add "Wallet" as Cash and "GCash" as E-wallet | The form for a new account has no balance. Both start at ₱0.00. |
| 2 | Edit "Wallet", enter 500 as the balance, and save | "Wallet" and the Total Balance are ₱500.00. The notification names "Wallet" and shows ₱500.00. |
| 3 | Edit "Wallet" again and enter -50, then nothing, then 1.234, then 1000000000, saving each time | Each is refused with its own message beside the balance. The form keeps what was entered. |
| 4 | Enter 350 and save | "Wallet" and the Total Balance are ₱350.00 |
| 5 | Open Income/Expense, then Home | Both lists show "Balance adjustment" with -₱150.00 above one with +₱500.00, for "Wallet", without color. Only Income/Expense has "Delete", and neither has "Edit". |
| 6 | Rename "Wallet" to "Pocket money" without touching the balance | Only the name changes. No new adjustment is listed. |
| 7 | On Home, press the card of "GCash" with the mouse | The Accounts page opens without a form. "GCash" has a visible outline. |
| 8 | Press Tab, then Enter | The edit form of "GCash" opens. Cancel closes it without a question. |
| 9 | On Home, press the Total Balance | Nothing happens |
| 10 | On Income/Expense, delete the adjustment of -₱150.00 | After the question, "Pocket money" and the Total Balance are ₱500.00 |
| 11 | Try to delete the account "Pocket money" | It is refused, because 1 balance adjustment uses it |
| 12 | Log an expense of 500 from it, then delete the adjustment of +₱500.00 | The balance is -₱500.00. Its edit form shows -500.00. |
| 13 | Change only its type and save, then change its balance to 0 and save | Both work. The balance is -₱500.00 after the first and ₱0.00 after the second. |
| 14 | Add three more accounts, narrow the window to 360 by 480, and press a card on Home | The account is scrolled into view with its outline. The edit form and all lists can be read and reached. |
| 15 | Do steps 4, 7, 8, and 10 with only the keyboard | Every step works, with visible focus |
| 16 | Close and reopen the app | Everything is as it was |

## Existing data

1. Log entries and a transfer with the version from before this feature, in a separate data folder. Note every balance.
2. Open the same folder with this version.
3. Every entry, transfer, account, and balance is the same, and there are no balance adjustments.

Two windows with different information are not tried by hand. `src-tauri/tests/balance_adjustments.rs` checks them.

What each rule means exactly is in the [data model](./data-model.md) and the [contracts](./contracts/).
