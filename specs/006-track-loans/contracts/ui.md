# Contract: User Interface

This adds to the UI contracts of [002](../../002-home-page/contracts/ui.md), [003](../../003-manage-accounts/contracts/ui.md),
[004](../../004-edit-account-balance/contracts/ui.md), and [005](../../005-plan-budgets/contracts/ui.md). What is not mentioned here stays the same.

## Layout

```text
Loans page                                      Loan form, borrowed with a schedule
+-------------------------------------------+   +---------------------------------+
| Loans                         [Add loan]  |   | New loan    Scheduled payments  |
|-------------------------------------------|   |                           (•  ) |
| [▦] Home Credit                  Overdue  |   | [ Installment  | (Personal)   ] |
|     Installment · You owe                 |   | [ (I borrowed) |  I lent      ] |
|     Due Jan 15, 2027                      |   | Amount (required)               |
|     3/12 paid            ₱18,000.00 total |   | [ ₱ 3,000.00                  ] |
|     [Record payment]         [✎] [🗑]     |   | Who from (required)             |
|-------------------------------------------|   | [ Ana                         ] |
| [▦] Ben                                   |   | To what account (required)      |
|     Lent · Owed to you                    |   | [ GCash                     v ] |
|     No due date                           |   | Date borrowed (required)        |
|     ₱200.00 of ₱500.00 paid ₱500.00 total |   | [ 12/24/2026                  ] |
|     [Record money received]  [✎] [🗑]     |   | Number of payments  How often   |
+-------------------------------------------+   | [ 3              ][ Monthly v ] |
                                                | Total: ₱3,000.00                |
Details                                         | ₱1,000.00 each payment          |
+-------------------------------------------+   | [          Save loan          ] |
| [Back to loans]          [✎] [🗑]         |   | [           Cancel            ] |
| Home Credit                               |   +---------------------------------+
| Installment · You owe                     |
| ₱13,500.00 left                           |   Payment form
| [======----------------]                  |   +---------------------------------+
| ₱4,500.00 of ₱18,000.00 paid · 3/12 paid  |   | Record payment                  |
| Next: ₱1,500.00 due Apr 15, 2027          |   | Home Credit · 4 of 12           |
| [Record payment]                          |   | ₱1,500.00 due Apr 15, 2027      |
|-------------------------------------------|   | From what account (required)    |
| Payments                                  |   | [ BPI                       v ] |
|  1  Jan 15, 2027      ₱1,500.00  Paid     |   | Date paid (required)            |
|  4  Apr 15, 2027      ₱1,500.00  Unpaid   |   | [ 04/12/2027                  ] |
|-------------------------------------------|   | [        Save payment         ] |
| History                                   |   | [           Cancel            ] |
|  Loan payment −₱1,500.00                  |   +---------------------------------+
|  BPI · Mar 14, 2027                  [🗑] |
+-------------------------------------------+
```

```text
Home page, page area from 720 pixels
+--- 70% -----------------------------------+  +--- 30% ---------+
| Budget                          [See all] |  | Recently        |
| ...                                       |  | added [See all] |
+-------------------------------------------+  |-----------------|
+-------------------------------------------+  | ...             |
| Loans                           [See all] |  |                 |
|-------------------------------------------|  |                 |
| Home Credit                     ₱1,500.00 |  |                 |
| Due Jan 15, 2027 · Installment ·  Overdue |  |                 |
| You owe                                   |  |                 |
|-------------------------------------------|  |                 |
| Ben                          ₱500.00 left |  |                 |
| No due date · Lent · Owed to you          |  |                 |
+-------------------------------------------+  +-----------------+
```

In a page area below 720 pixels, "Budget", "Loans", and "Recently added" are below each other.

The three fill what is left of the window, and the budget and the loans share their height 3 to 2. Each scrolls on its own. Together they are at least 384
pixels high beside each other, and 992 pixels below each other. Only a window with less space makes the page scroll.

In a narrow window, parts of a row that do not fit beside each other go below each other. Nothing is shortened.

## Components

| Component | Behavior |
|---|---|
| `LoansPage`, `LoanRow` | Every loan, in the order given. Pressing a row opens its details. |
| `LoanOverview` | On the home page: every loan that is not paid, in the order given, with its next payment or what is left |
| `LoanDetailsView`, `DueDateList`, `LoanHistory` | One loan |
| `LoanForm`, `LoanFormDialog` | For a new or saved loan |
| `PaymentForm`, `PaymentFormDialog` | For a payment of any kind of loan |
| `DeleteLoanDialog`, `DeletePaymentDialog` | Use the shared `DeleteDialog` |
| `ToggleSwitch` | New shared component: on or off |
| `Dialog`, `FormDialog` | Can have a control at the top right, beside the title |
| `TextField` | Can ask for a number keyboard |
| `EntryRow` | Also for the four types of loans |
| `Notification` | Can have a button that opens what it is about |
| `BudgetRow` | Also loans that are due and not planned |
| `BudgetForm`, `PlannedExpenseFields` | Also loans, and rows that are filled in by themselves |

## Text

| Where | Text |
|---|---|
| Navigation bar | Loans |
| Kinds in the form | "Installment loan", "Personal loan"; then "I borrowed", "I lent" |
| Kinds in the list | "Installment · You owe", "Borrowed · You owe", "Lent · Owed to you" |
| Status | "Overdue", "Paid", and nothing for an open one |
| Due date | "Due Jan 15, 2027", "No due date", and nothing for a paid loan |
| Paid | "3/12 paid", or "₱200.00 of ₱500.00 paid" without a schedule |
| Total | "₱18,000.00 total" |
| Loans page, loading | Loading your loans… |
| Loans page, none | You have no loans yet. Add one to keep track of what you owe and what others owe you. |
| Form titles | "New loan", "Edit loan" |
| Fields | "Store or lender", "Bill", "Total payments", "Payments already made", "Next payment due", "Interval"; "Amount", "Who from", "To what account", "Date borrowed", "Number of payments", "How often"; "Who to", "From what account", "Date lent" |
| Hint of the bill | What you pay each time. |
| Hint of payments already made | Before you added this loan. They change no balance. |
| Hint of the amount | If a part was already paid back, enter only what is left. |
| Switch | Scheduled payments |
| Intervals | "Daily", "Weekly", "Monthly", "Yearly" |
| Form, amounts | "Total: ₱18,000.00", then "₱1,500.00 each payment", or "₱333.33 each payment, and ₱333.34 for the last" |
| Note, from today, borrowed | This loan is from today, so its amount will be added to the balance of the account. |
| Note, from today, lent | This loan is from today, so its amount will be taken from the balance of the account. |
| Note, earlier date | This loan is not from today, so the balance of the account will not change. |
| Note, saved loan, change undone | This loan is not from today, so what it changed in the balance will be undone. |
| Note, saved loan, change kept | This loan has already changed the balance, and that stays. |
| Form, saved loan with payments | Only the name can be changed, because this loan has payments. Delete them first to change anything else. |
| Form, buttons | "Save loan" or "Save changes", "Cancel" |
| Without accounts, personal loan or payment | You need an account first. Add one on the Accounts page. |
| Its button | Go to Accounts |
| Buttons for a payment | "Record payment", or "Record money received" for a lent loan. The dialog has the same title. |
| Payment form | "₱1,500.00 due Apr 15, 2027", or "₱300.00 left" above an "Amount" field. "From what account" and "Date paid", or "To what account" and "Date received". |
| Its buttons | "Save payment", "Cancel" |
| Details | "₱13,500.00 left"; "₱4,500.00 of ₱18,000.00 paid · 3/12 paid"; "Next: ₱1,500.00 due Apr 15, 2027"; "4 payments were made before you added this loan." |
| Details, what was entered | A label and its value for each. Installment loan: "Bill", "Total payments", "First due date", "Interval". Personal loan: "Amount", "Account", "Date borrowed" or "Date lent", and with a schedule "Number of payments" and "How often". |
| Details, headings | "Payments", "History" |
| Status of a due date | "Paid", "Unpaid", "Overdue" |
| Details, buttons | "Back to loans", "Show earlier", "Show more" |
| History, none | Nothing has been recorded yet. |
| History, balance not changed | Did not change the balance |
| Lists of entries | "Borrowed" +₱3,000.00, "Lent" −₱500.00, "Loan payment" −₱1,500.00, "Paid back" +₱200.00, each with the loan's name, the account, and the date |
| Home page, a loan | "₱1,500.00" and "Due Jan 15, 2027 · Installment · You owe", or "₱500.00 left" and "No due date · Lent · Owed to you" |
| Home page, all loans are paid | All your loans are paid. |
| Home page, no loans | You have no loans yet. Add one on the Loans page. |
| Its buttons | "See all", or "Go to Loans" without loans |
| Budget row, due and not planned | "Due and not planned:", then "Home Credit ₱1,500.00" for each |
| Its button | Add to this budget |
| Budget form, loans that are due cannot be loaded | The loans that are due on these dates could not be loaded. |
| Its button | Try again |
| Loans in the dropdown of a budget | "Ana's debt · ₱3,000.00 left · No due date", "Home Credit · ₱13,500.00 left · Due Apr 15, 2027". The chosen one has only its name there, and the rest below it, so that no amount is cut. |
| Discard question | "The new loan will not be saved.", "The loan will stay as it was before you opened it.", or "The payment will not be saved." |
| Delete questions | "Delete this loan?" or "Delete this payment?", then what it is, "GCash will have ₱3,000.00 less." or "… more." for each account, or "No balance will change.", and "This cannot be undone." |
| Their buttons | "Keep loan" and "Delete loan"; "Keep payment" and "Delete payment" |
| Notifications | "Successfully added", "Successfully recorded", "Successfully updated", or "Successfully deleted", and the loan's name. Nothing else, except for the ">" button. |
| Its button | ">" as an icon, with the tooltip "Open loan" |

Invalid fields have the messages from the [command contract](./tauri-commands.md#messages).

## Behavior

- "Loans" is the last page button in the navigation bar. Pressing it while details are open shows the list.
- "Add loan" is shown once the loans are loaded, like "Add budget". Only the list scrolls, so the button stays in reach.
- The whole row opens the details, except for its buttons.
- A new form starts with "Installment loan", 0 payments already made, "Monthly", and today as the date borrowed or lent. Everything else is empty. When there is only one account, it
  is chosen.
- Switching the kind keeps the name, the number of payments, the interval, the amount between "I borrowed" and "I lent", the account, and the date. Messages of fields that go
  away disappear. Focus stays on the kind.
- The note about the balance is below the date of a personal loan. "Today" is the day on which the form was opened. Without a valid date, there is no note.
  "Saved date" is the date that a saved loan already has, whichever day that is.

  | Loan | Saved date | Today | Earlier date |
  |---|---|---|---|
  | New | | From today | Earlier date |
  | Saved, changed the balance (`changedBalance`) | No note | Change kept | Change undone |
  | Saved, did not change it | No note | From today | Earlier date |

- The kind is not shown as a choice when editing. The switch is, unless the loan has payments.
- The switch is at the top right of the dialog for "I borrowed" only. Turning it on shows the number of payments and how often at the end of the fields. Focus stays on it.
- The form always starts with focus on its first field or choice, not on the switch.
- The amounts below the fields follow every change. They are left out until they can be calculated.
- The payment form of a scheduled loan has no field for the amount. Without a schedule, the amount starts empty.
- Its account starts with that of a personal loan, or else with the only account there is, and its date with today.
- "Record payment" and "Record money received" are not shown for a paid loan.
- Opening details moves focus to them and starts at the top. "Back to loans" moves focus to the same loan in the list, which is scrolled into view.
- When the open loan is gone, the list is shown with focus on it.
- Due dates start with the 100 that have the earliest unpaid one. "Show earlier" adds the 100 before them, and "Show more" the 100 after. History shows 100 and then 100 more.
- Actions on an entry of a loan are not shown on the Income/Expense page.
- Rows for loans that are due are filled in when the form for a new or copied budget opens, after the other rows. A new range replaces them. A row stays as it is once the user has
  changed its loan or amount, and a removed loan stays away until the form is closed.
- A copy leaves out loans that have a schedule and nothing due in its range, or that are paid or deleted. If no row is left, it starts with an empty one.
- When the loans that are due in a custom range cannot be loaded, the message for that is below the dates, with "Try again". The rows stay as they are, and saving is refused with focus on
  "Try again". Changing the dates also tries again.
- "Add to this budget" opens the form of the budget with these loans as further rows. Closing it asks first only when the user changed something after that.
- Pressing ">" in a notification opens the Loans page with the details of that loan, from any page, and moves focus to them. After a loan is deleted, there is no button. If the loan is gone by
  then, the list is shown. The notification still disappears after 5 seconds.
- Opening any of these forms on a new day reads everything again first, as for budgets.

## Accessibility

| Element | What screen readers get |
|---|---|
| List of loans | A list. Each loan's name is a heading and a button that says "Home Credit, open loan". |
| Actions of a row | "Record payment", "Edit", or "Delete", then the loan's name and what is left |
| Switch | A switch named "Scheduled payments", on or off, and that fields were added or removed |
| Kind of loan | Two required groups of options, "Kind of loan" and "Did you borrow or lend?" |
| Amounts and the note about the balance in the form | The note is announced when it appears or changes after the form was opened. The amounts are the description of the number of payments and not announced while typing. |
| What was entered, in the details | A list of labels with their values |
| Details | A region named after the loan, with headings for "Payments" and "History" |
| Due dates | A table with the columns number, date, amount, and status |
| "Show earlier", "Show more" | With what they show, such as "Show earlier payments" |
| Loans on the home page | A region named "Loans" with a list, in which each name is a heading. "See all loans" for the button. |
| Parts of the home page whose content does not fit | A group that Tab reaches, such as "Loans, scrollable", so that the arrow keys can scroll it |
| Loans in a budget | The same as categories, with their label |
| Button in a notification | "Open loan Home Credit". It is not a part of what is announced. |
| Bars and icons | Nothing. The words beside them say the same. |

## Design rules

How this feature meets the rules in [Designs/design.md](../../../Designs/design.md) where it adds something.

| Rule | In this feature | Check |
|---|---|---|
| Usable at all window sizes | Rows, forms, and due dates wrap. The switch goes below the title when it does not fit. | `responsive.e2e.ts` at the existing sizes, with the longest name, the largest amounts, and 3,650 payments |
| Shared theme and components | One new shared component, `ToggleSwitch`. `UsageBar`, `ListRow`, `DateField`, and `ChoiceSwitch` are reused. | Review |
| Most important content is most prominent | In the list, the name, due date, and total. In the details, what is left is the largest text. | End-to-end check of text sizes |
| At most one main action in each group | "Add loan" on the list, "Record payment" in the details, and the save button in each form are solid white. "Record payment" in a row is quiet. | Integration tests |
| Color only for meaning | Overdue, borrowed, and lent are neutral and said in words. Amounts of loans are never green or red. | Component tests |
| The selected option is solid white with black | The switch is solid white when it is on | Component tests, and contrast in `theme.test.ts` |
| Icon buttons | "Edit" and "Delete" are the same as in every list | Component tests |
| Notifications | Same component, place, and time, with only the loan's name and the ">" button | Integration tests, and an end-to-end test that presses it |
