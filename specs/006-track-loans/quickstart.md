# Quickstart: Validate Loans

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

Start with an empty data folder:

```bash
POCKET_DATA_DIR=/path/to/an/empty/folder npm run tauri dev
```

| # | Action | Expected |
|---|---|---|
| 1 | Choose "Loans", then "Add loan", then "Personal loan" | The page says that there are no loans. The form says that an account is needed first, and offers "Go to Accounts". |
| 2 | Add the accounts "BPI" and "GCash", and edit their balances to 5000 and 200 | As before this feature |
| 3 | Add an installment loan and save it empty | Each empty field has a message. Nothing is lost. |
| 4 | Enter "Home Credit", 1500, 12 total payments, 4 already made, a date next month, and "Monthly" | "Total: ₱18,000.00" and "₱1,500.00 each payment" while typing. After saving, "4/12 paid", and no balance has changed. |
| 5 | Record a payment from "GCash", then from "BPI", and press ">" in the notification | The first is refused, because the account has less. After the second, "BPI" has ₱3,500.00, and the loan has "5/12 paid" and the next due date. The notification has only "Home Credit" and ">", which opens its details. |
| 6 | Borrow 3000 from "Ana" to "GCash", dated today, with 3 monthly scheduled payments | The form says that the amount will be added to the balance. "GCash" has ₱3,200.00. The details show 3 due dates with ₱1,000.00, the first one month from today. |
| 7 | Lend 500 to "Ben" from "GCash", dated today | "GCash" has ₱2,700.00. The loan has "No due date" and "₱0.00 of ₱500.00 paid". |
| 8 | Record ₱200.00 received from Ben, then try 400, then ₱300.00 | "₱200.00 of ₱500.00 paid". 400 is refused, because only ₱300.00 is left. Then the loan is paid, and "GCash" has ₱3,200.00. |
| 9 | Try to record a payment to Ana that is dated yesterday, then borrow 1000 from "Carlos" to "GCash", dated yesterday | The payment is refused, because the loan is from today. For Carlos, the form says that the balance will not change, and it does not. The loan is not in the list on Income/Expense. |
| 10 | Open Income/Expense and Home | The borrowing, lending, and payments of steps 5 to 8 are listed with their signs, without actions, and not in green or red |
| 11 | Open the form for a new budget, and choose the whole month in which "Home Credit" is due next | "Home Credit" is filled in with ₱1,500.00, and "Ana's debt" with ₱1,000.00, because a payment to Ana is due in that month too. The dropdown also has "Carlos's debt", but not Ben. |
| 12 | Choose a custom range in which nothing is due, then the first one again | Both go away and come back. Remove "Home Credit" and change the dates again: it stays away. Then cancel, and save a budget as in step 11 with both. |
| 13 | Save a budget for today with only Food, then add an installment loan that is due today | The budget says that this loan is due and not planned. "Add to this budget" opens its form with the loan. After saving, the message is gone. |
| 14 | Record that payment | The budget shows it as spent for the loan, and that much less remains |
| 15 | Delete the payment from the history of the loan | The balance, the loan, and the budget are as before step 14 |
| 16 | Edit "Home Credit" | Only the name can be changed, and the form says why. The budget shows the new name. |
| 17 | Delete "Home Credit" | The question says that "BPI" will have ₱1,500.00 more, and so it does. The budget of step 12 keeps the planned amount and the name, followed by "(deleted)". |
| 18 | Try to delete "GCash" | The message counts its loans and loan payments, and says to delete them on the Loans page |
| 19 | Add a loan with 3,650 daily payments, of which 500 were made, and open it | The first due dates shown include the next one. "Show more" adds 100. |
| 20 | Narrow the window to 360 by 480 and look at the list, the details, and both forms | Everything can be read and reached |
| 21 | Do steps 4 to 8 with only the keyboard | Every step works, with visible focus |
| 22 | Close and reopen the app | Everything is as it was |

## Time limits

The limits of SC-007 are checked with an optimized build on the project owner's computer, as in [005](../005-plan-budgets/quickstart.md#time-limits). The data folder has 10,000 entries,
1,000 transfers, 20 accounts, 100 budgets that each cover everything and plan all 9 categories, and 100 loans with 100 payments each.

| Action | Limit |
|---|---|
| Start the app, first with data from before this feature and then with the loans | Home is complete within 2 seconds |
| Add, edit, and delete a loan, a payment, an entry, and a budget | The new amounts are shown within 1 second |
| Open a loan with 3,650 payments | Its details are shown within 1 second |

## Existing data

1. Log entries and a transfer, change a balance, and add a budget with the version from before this feature, in a separate data folder. Note every balance.
2. Open the same folder with this version.
3. Everything is the same, and there are no loans.

Midnight, two windows with different information, and stopping the app while it saves are not tried by hand. Automated tests check them.

What each rule means exactly is in the [data model](./data-model.md) and the [contracts](./contracts/).
