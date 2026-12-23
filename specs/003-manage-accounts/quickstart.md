# Quickstart: Validate Accounts and Transfers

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

All must pass on Windows, macOS, and Linux. The end-to-end tests open app windows one at a time. The start time in
SC-007 is measured as described in the [002 quickstart](../002-home-page/quickstart.md#start-time).

## Before opening your own entries with this version

This version changes the database without making a copy first, and older versions cannot open it afterwards. For
the checks below, use a separate data folder.

## Manual scenarios

Start with an empty data folder, in a window at least 1000 pixels wide:

```bash
POCKET_DATA_DIR=/path/to/an/empty/folder npm run tauri dev
```

| # | Action | Expected |
|---|---|---|
| 1 | Open the app | Home shows ₱0.00 and says that there are no accounts yet. "Go to Accounts" opens the Accounts page. The bar has "Income/Expense" and "Accounts". |
| 2 | Open Income/Expense | There is no Log button. The page says that an account is needed, and "Go to Accounts" opens the Accounts page. |
| 3 | Add "Wallet" as Cash. Then try to add " wallet " | The first is listed with ₱0.00, and a notification names it. The second is refused, because the name is used. |
| 4 | Open Income/Expense and press Log | "Wallet" is already chosen, and the form says that it is empty. Saving an expense is refused. "Transfer" cannot be chosen, and the form says why. |
| 5 | Switch to Income and log 5000 | The message about the empty account is gone. "Wallet" and the Total Balance are ₱5,000.00. The entry shows "Wallet". |
| 6 | Look at the home page. Add "GCash" as E-wallet and look again. Then press Log and save without choosing an account | "Wallet" fills the space beside the Total Balance. With "GCash", each has a row of its own. A message asks for an account. |
| 7 | Enter 500 and a note, choose "Wallet", then switch to Transfer | The amount and note stay, "From" is "Wallet", and "To" is empty |
| 8 | Choose "Wallet" on both sides and save, then change "To" to "GCash" and save | The first is refused. The second leaves ₱4,500.00 and ₱500.00, with the same Total Balance. |
| 9 | Look at the list and at the home page | The transfer is first in both, marked as a transfer, with both accounts and no color |
| 10 | Try to transfer 600 from "GCash" to "Wallet", then transfer 500 | The first is refused, because "GCash" has only ₱500.00. The second leaves it with ₱0.00, and it is now called empty as "From" or for an expense, but not as "To". |
| 11 | Edit that transfer to 100, then delete the other one | Both balances are corrected each time. There is no type switch while editing. |
| 12 | Edit the income and change its account to "GCash" | The amount moves to "GCash", and the Total Balance stays the same |
| 13 | Rename "GCash" to "Maya", then look at every page | The new name is everywhere, and no balance has changed |
| 14 | Try to delete "Maya" | It is refused, with the number of entries and transfers that use it |
| 15 | Add three more accounts, looking at the home page after each, then delete one of them | The cards leave no gap: the third fills the second row, and four are 2 by 2. The home page shows the first 4 cards and "See more" with 5 accounts, and no "See more" with 4 |
| 16 | Toggle the navigation bar again and again on the home page | It stays smooth, and the cards change their place at most once each time |
| 17 | Narrow the window to 360 by 480 pixels and open every page and form | Everything can be read and reached, and nothing scrolls sideways |
| 18 | Do steps 3, 7, 8, and 14 with only the keyboard | Every step works, with visible focus |
| 19 | Close and reopen the app | Everything is as it was |

## Existing entries

1. Log a few entries with the version on `main`, in a separate data folder, and note the Total Balance.
2. Open the same folder with this version.
3. There is one account, "Cash", with every entry and the same balance. The Total Balance has not changed.
4. Rename "Cash", close and reopen the app, and check that no second "Cash" appears.
