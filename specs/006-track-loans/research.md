# Research: Track Loans

No technical unknowns remain. These are the design choices, checked against the current code. The database change, the queries, the due dates, and the
amounts were tried outside the app on made-up data.

## 1. Where the money of loans is stored

- **Decision**: Borrowing, lending, and payments are rows of the existing table `entries`, with four new types and a link to their loan. A new table `loans` has
  what the user entered about each loan.
- **Rationale**: They have to be in the same lists as entries, in the same order and limits (FR-021), and "Recently added" sorts by the ID that this one table
  gives. Balances, both lists, and the check that an account has enough money then need only a few new cases. Transfers and balance adjustments were added in
  the same way.
- **Four types**: `borrowing` and `repayment` add to a balance, `lending` and `payment` take from it. The sign follows from the type alone, so that adding up
  balances does not need the loan.
- **Alternatives considered**: A table for payments (two sequences of IDs, so the order in which things were added is lost; every list and balance needs a union);
  ordinary income and expenses with a mark (would count as income and need a category, against FR-021 and FR-026).

## 2. Changing the database

- **Decision**: Migration step 5 creates `loans` and `planned_loans`, and moves the entries to a new table with the new types, as steps 2 and 3 did.
- **Trial**: With 10,000 entries, 1,000 transfers, and a budget, it took 26 milliseconds. Every entry was the same afterwards, and the ID of a deleted entry was
  still not used again. SQLite refused each of six rows that break a rule, such as a lent loan with a schedule or a payment without a loan. Deleting a loan also
  deleted its 100 payments.

## 3. What is calculated, and how fast

- **Decision**: What is paid, left, and due next is never stored. Payments are read as sums per loan and account. For budgets, payments join the existing sums per day.
- **Trial**: With 10,000 more rows for 100 loans with 100 payments each, in SQLite alone:

  | Query | Time |
  |---|---|
  | All balances | 18 ms |
  | Sums per day, for budgets (14,745 rows) | 22 ms |
  | What is paid of every loan | 4 ms |
  | History of one loan | 0.1 ms |

- **In Rust**: A budget finds the planned expense of a sum through a map and not by searching its list, because it can now have more than nine. The unpaid due dates of a
  loan are worked out once per overview, in order, so that each range only has to find its first and last. The speed test has to confirm both.

## 4. Due dates

- **Decision**: Rust counts every due date from one fixed day: "Next payment due" plus 0, 1, 2… intervals, or "Date borrowed" plus 1, 2, 3… intervals. chrono's
  `checked_add_months` gives the last day of a month that is too short.
- **Trial**: For every start day from January 1, 2024 to December 31, 2028 and each interval, 61 due dates were always in order. Counting each one from the one
  before it gave wrong days for 149 combinations: January 31, February 28, March 28. This is why FR-012 now says from which day to count, also for a borrowed loan, whose
  first due date can already be shortened.
- **Limit**: A schedule whose last due date is after December 31, 9999 is refused beside the number of payments.

## 5. Amounts of the payments

- **Decision**: Payments cover the due dates in the order in which they were recorded. A paid due date has the amount of its payment. An unpaid one has the divided
  amount, except that the last one has everything that is still left.
- **Rationale**: A user can delete any payment (FR-037), so the one with the extra centavos can be gone while others remain. With this rule, the due dates always
  add up to the total, and the loan is paid exactly when nothing is left.
- **Trial**: 20,000 loans with random payments and deletions had no wrong sum.
- **Alternatives considered**: Only the latest payment can be deleted (against FR-037).

## 6. A loan that is dated today

- **Decision**: The form sends the day on which it was opened. Rust saves the borrowing or lending as an entry only when the date of the loan is that day. Otherwise there is
  no entry, so nothing is in the lists and no balance changes (FR-018, FR-021). Whether a loan changed its balance is therefore never stored twice.
- **Editing**: With the same date, an existing entry is updated or stays absent. With another date, this is decided again (FR-036).
- **Warning**: The form says for every valid date what happens to the balance. A borrowed loan that was partly paid back today is dated today and raises the balance, which
  the user then sees before saving. A checkbox for this case was considered, but the project owner preferred the simpler warning.
- **Midnight**: A form that is saved after midnight still counts its own "today" (Edge Cases). A date after the real today is refused as always.
- **Time**: Such an entry, and every payment, has the chosen date and the time of saving, for the order in the lists. The app shows only the date.

## 7. One read for everything

- **Decision**: `get_overview` also returns all loans, and the due dates and history of one loan when it is given its ID.
- **Rationale**: As in [005](../005-plan-budgets/research.md#3-one-read-for-everything), every change ends with reading the overview. Details that are open are then
  up to date with it, come from the same point in time, and use the same messages for loading and failure. If the loan is gone, the answer has none, and the page goes back to the list.
- **Size**: 3,650 due dates, the most there can be, are about 330 KB. This is read only while such a loan is open. The page draws 100 at a time.
- **Alternatives considered**: A `get_loan` command (a second state to load, retry, and keep in step).

## 8. Loans in a budget

- **Decision**: A planned expense is for a category or a loan. Loans have a table `planned_loans` beside `planned_expenses`. In the commands, both are one list, where a loan has
  the key `loan-12`. Every planned expense also comes with its label.
- **Deleted loans**: The budget keeps the amount under the same name (FR-038). The row therefore keeps the loan's ID, which is never used again, and gets the
  label when the loan is deleted. The database cannot check this link, so Rust does when a budget is saved.
- **Alternatives considered**: Loans in the column for categories (existing versions of the rule and the table would mean two things); hiding deleted loans instead of deleting
  them (keeps names and amounts that the user wanted gone).

## 9. Filling in what is due

- **Decision**: Rust works out what is due in a range. The overview has the result for every preset, for the range of a copy, and for what a saved budget does not plan. For a custom
  range, the form asks with the new command `list_due_loans` after each change of a date, and only uses the answer to the latest one.
- **Rationale**: A form opens with its loans at once, so there is nothing that can fail, and closing it does not ask to discard loans that the user did not add.
- **Rows**: The form knows for each row whether it was filled in by itself. A new range replaces only those. A row whose loan or amount the user changed is theirs, and a loan that
  they removed or replaced does not come back until the form is closed (FR-023). Saving waits for an answer that is still on its way.
- **Failure**: Only a custom range asks while the form is open. When that fails, the form shows a message with "Try again" and does not save, because rows for other dates
  could be wrong and saving needs the same database.

## 10. The money that an account has

- **Decision**: The limit and its messages move from `entries/validation.rs` to `accounts/spending.rs`, and lending and payments use them too.
- **Rationale**: FR-019 asks for the same rule. A scheduled payment has a fixed amount, so its message is beside the account and says to choose another one.

## 11. Recording a payment twice

- **Decision**: The form sends what was left when it was opened. If that is no longer so, Rust saves nothing and says that the loan has changed.
- **Rationale**: With a schedule, a second window would otherwise silently pay the next due date. The same check covers a button that is pressed twice.

## 12. Loans page and details

- **Decision**: The details replace the list on the same page, with a "Back to loans" button. "Loans" stays the current page in the navigation bar. Focus moves to the
  details, and back to the loan in the list, in the way that the cards of accounts already move it.
- **Due dates**: Pages of 100, starting with the one that has the earliest unpaid due date. Buttons show the ones before and after. The next due date is also at the
  top, so that it is always in view.
- **Alternatives considered**: Details in a dialog (too much for a small window, and dialogs for a payment would be on top of it).

## 13. Forms

- **Loan form**: One form for all kinds, as for entries and transfers. The dialog around it holds the kind and the switch, because the switch is at the top right of the dialog, beside
  its title. `ToggleSwitch` is a new shared component, a button with the role `switch`.
- **Preview**: `preview_loan` returns the total and the amount of each payment while the user types, like `preview_budget`.
- **With payments**: Only the name can be changed (FR-036). The form shows only the name and the reason, and uses `rename_loan`, so that a form with old values cannot
  change anything else.
- **Dates**: The existing `DateField`, which opens the calendar of the system.

## 14. Design rules

- **Decision**: A notification about a loan shows only its name and a ">" icon button that opens its details, as the project owner decided. `Designs/design.md` says so
  since version 1.12.0 of the constitution. Nothing else in this feature needs a new rule: overdue is said in words, not in red.
- **How**: `Notification` can be given a name for the button and what it does. Everything else in it still lets presses through to the page. The button is outside the part that
  screen readers announce, so they read what happened and not the button, which comes after the page in the Tab order.
- **Time**: It still disappears after 5 seconds, as the rules say. Nobody depends on the button, because every loan can be opened from the Loans page. If it has focus
  when it disappears, focus moves to the page.
