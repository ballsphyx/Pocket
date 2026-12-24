# Quickstart: Validate Budgets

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
| 1 | Open Home, then choose "Go to Budget" | Home says that there is no budget for today. The Budget page opens and says that there are none. |
| 2 | Choose "Add budget" | "1 month" is chosen, with its dates from today and number of days, and no date fields. There is one empty planned expense. |
| 3 | Choose each preset | The dates and the number of days follow. All start today. |
| 4 | Choose "Custom range", then type a start of December 24 and an end of January 5 of the next year | Both fields appear with the dates chosen before. Then "13 days". |
| 5 | Put the end before the start, leave the rest empty, and save | Name, end date, expected income, category, and amount each have a message. Nothing is lost. |
| 6 | Enter "Example", "1 month", an expected income of 600, and Food at 700 | "₱100.00 more than your expected income", without red |
| 7 | Change Food to 400 and save | The notification names "Example". The page shows ₱600.00 remaining, and with the categories, "Planned: ₱400.00". |
| 8 | Add the account "Wallet", edit its balance to 800, then log ₱300.00 for Food and ₱200.00 for Health | The Total Balance is ₱300.00. The budget has ₱100.00 remaining, ₱100.00 left for Food, and ₱200.00 not planned. |
| 9 | Open Home | The budget takes 70% of the row and "Recently added" 30%. Both are complete and readable. |
| 10 | Log ₱150.00 for Food | The budget and Food are both over by ₱50.00, in red and in words, with full bars |
| 11 | Log income of ₱1,000.00 | The budget shows it as received. What remains does not change. |
| 12 | Add a budget "Today" that starts and ends today | "1 day" and "Last day". Home now shows this one. The expenses of today count in both. |
| 13 | Edit "Example", change Food to 450 and the expected income to 650, and save | ₱0.00 is left for Food and ₱0.00 remains. Both bars are full, and nothing is red. |
| 14 | Copy "Example" and save it | The form has the month after it. The copy is "Upcoming" with nothing spent, and the original is the same. |
| 15 | Delete the copy and "Today" | Each question shows the name and dates. No entry or balance changes. |
| 16 | Narrow the window to 360 by 480 and look at Home, the Budget page, and the form | The budget is above "Recently added". Everything can be read and reached. |
| 17 | Do steps 2 to 7, 14, and 15 with only the keyboard | Every step works, with visible focus |
| 18 | Close and reopen the app | Everything is as it was |

## Time limits

The limits of SC-006 are checked with an optimized build on the project owner's computer, in the way that
[002](../002-home-page/quickstart.md#start-time) describes for the start. The data folder has 10,000 entries, 1,000 transfers, 20 accounts, and
100 budgets that each cover every entry and plan all 9 categories.

| Action | Limit |
|---|---|
| Start the app, first with data from before this feature and then with the budgets | Home is complete within 2 seconds |
| Log, edit, and delete an entry and a transfer; add, edit, and delete an account and a budget; change a balance and delete that adjustment | The new amounts are shown within 1 second |
| Change a date and an amount in the budget form | The number of days and the totals follow within 0.1 seconds |

## Existing data

1. Log entries and a transfer, and change a balance, with the version from before this feature, in a separate data folder. Note every balance.
2. Open the same folder with this version.
3. Every entry, transfer, balance adjustment, account, and balance is the same, and there are no budgets.

Midnight, two windows with different information, and stopping the app while it saves are not tried by hand. Automated tests check them.

What each rule means exactly is in the [data model](./data-model.md) and the [contracts](./contracts/).
