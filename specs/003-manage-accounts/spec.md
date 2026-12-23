# Feature Specification: Manage Accounts

**Feature Branch**: `003-manage-accounts`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "I want to create, and manage accounts for different types of wallets (cash, e-wallet, banks). This should be seen from the home page next to the total balance in smaller cards or containers than the total balance. The navlink to manage these accounts should be in the sidebar. The accounts page should display a list of my accounts or say that i don't have accounts yet and then an add account button. User shouldn't be able to log income/expenses without attaching it to an account. Users should also be able to transfer money from account to account."

In this specification, an "account" is a place where the user keeps money. It has nothing to do with
signing in.

## Clarifications

### Session 2026-12-23

- Q: Which account do entries belong to that were logged before accounts existed? → A: Pocket creates an account named "Cash", of type Cash, and puts all of them in it. Users can rename it and move entries later.
- Q: Can users enter a starting balance when they add an account? → A: No, every account starts at ₱0.00. Money already in it is logged as income, as before.
- Q: What happens when users want to delete an account that has entries or transfers? → A: It cannot be deleted until they are moved or deleted, and a message explains why.
- Q: When there are more accounts than fit next to the Total Balance, what does the home page do with the rest? → A: It shows only the first 4, in the order in which they were added, and a "See more" button that opens the Accounts page.
- Q: Where are saved transfers listed? → A: In the list on the Income/Expense page, mixed in by date with entries and marked as transfers. The page is expected to be renamed to "Transactions" in a later feature.
- Q: Where do users start a new transfer? → A: In the Log form, as a third choice next to Expense and Income. Choosing Transfer replaces the category and the account with "From" and "To" accounts.
- Q: Do transfers also appear under "Recently added" on the home page? → A: Yes, the 10 most recently added items can be entries or transfers.
- Q: With more than one account, which one is already chosen when the Log form opens? → A: None, the user picks it each time, as with the category.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Add My Accounts (Priority: P1)

A user opens "Accounts" from the navigation bar. At first, the page says that they have no accounts yet
and offers an "Add account" button. They add their wallet, their e-wallet, and their bank account, and
the page lists each with its type and balance.

**Why this priority**: Everything else in this feature needs accounts to exist.

**Independent Test**: With no accounts, open Accounts, add one of each type, restart the app, and confirm
that all three are listed with the correct names, types, and balances.

**Acceptance Scenarios**:

1. **Given** any page is open, **When** the user chooses "Accounts" in the navigation bar, **Then** the
   Accounts page opens and its button is marked as the current page.
2. **Given** there are no accounts, **When** the user opens the Accounts page, **Then** it says that they
   have no accounts yet and shows an "Add account" button.
3. **Given** the form for a new account is open, **When** the user enters "GCash", picks "E-wallet", and
   saves, **Then** the form closes, a confirmation appears, and "GCash" is listed as an e-wallet with a
   balance of ₱0.00.
4. **Given** the name or the type is missing, **When** the user tries to save, **Then** nothing is saved, a
   message identifies each field to fix, and the values already entered are kept.
5. **Given** an account named "GCash", **When** the user tries to add another named " gcash ", **Then**
   nothing is saved and a message says that the name is already used.
6. **Given** at least one account, **When** the user opens the Accounts page, **Then** the "Add account"
   button is still there, with the list.
7. **Given** saved accounts, **When** the user closes and reopens the app, **Then** they are still listed,
   unchanged.

---

### User Story 2 - Log Income and Expenses to an Account (Priority: P2)

A user who logs an entry also chooses the account that the money went into or came out of. The balance of
that account changes with it. Without an account, nothing can be logged.

**Why this priority**: This is what makes the balance of each account correct. It needs accounts first.

**Independent Test**: With accounts "Wallet" and "GCash", log an expense to "Wallet" and confirm that only
the balance of "Wallet" and the Total Balance go down by its amount.

**Acceptance Scenarios**:

1. **Given** accounts "Wallet" with ₱500.00 and "GCash" with ₱1,000.00, **When** the user logs an expense of
   ₱120.00 to "Wallet", **Then** "Wallet" has ₱380.00, "GCash" still has ₱1,000.00, and the Total Balance
   is ₱120.00 lower.
2. **Given** two accounts and an open form for a new entry, **When** the user tries to save without choosing
   an account, **Then** nothing is saved, a message asks for an account, and the entered values are kept.
3. **Given** there are no accounts, **When** the user opens the Income/Expense page, **Then** they cannot
   open the form for a new entry. The page says that an account is needed first and offers a way to the
   Accounts page.
4. **Given** exactly one account, **When** the user opens the form for a new entry, **Then** that account
   is already chosen.
5. **Given** an expense of ₱120.00 in "Wallet", **When** the user edits it and changes the account to "GCash",
   **Then** "Wallet" goes up by ₱120.00, "GCash" goes down by ₱120.00, and the Total Balance is unchanged.
6. **Given** an entry in "GCash", **When** the user deletes it, **Then** the balance of "GCash" no longer
   includes it.
7. **Given** saved entries, **When** the user views them on the home page or the Income/Expense page,
   **Then** each shows the name of its account.
8. **Given** entries that were logged before accounts existed, **When** the user opens the app with this
   feature for the first time, **Then** an account named "Cash", of type Cash, holds all of them, its balance
   equals the Total Balance, and the Total Balance is unchanged.
9. **Given** no saved entries, **When** the user opens the app with this feature for the first time, **Then**
   there are no accounts.
10. **Given** a new account "BPI" that already holds ₱5,000.00 in real life, **When** the user logs income of
    ₱5,000.00 to it, **Then** "BPI" has ₱5,000.00 and the Total Balance is ₱5,000.00 higher.

---

### User Story 3 - See My Accounts on the Home Page (Priority: P3)

A user opens Pocket and sees how much they have in total and, next to it, how much of that is in each
account.

**Why this priority**: It answers "where is my money?" at a glance, but the same balances can already be
seen on the Accounts page.

**Independent Test**: With three accounts, open the app and confirm that each has a card beside the Total
Balance that is smaller than it, and that the balances add up to the Total Balance. Add two more, and confirm
that only four have a card and that "See more" opens the Accounts page.

**Acceptance Scenarios**:

1. **Given** three accounts, **When** the user opens the home page in a wide window, **Then** each account
   has its own card next to the Total Balance, showing its name, type, and balance. The cards are smaller
   than the Total Balance's, and so is their text.
2. **Given** three accounts, **When** the user opens the home page in a narrow window, **Then** the cards are
   below the Total Balance and above "Recently added".
3. **Given** there are no accounts, **When** the user opens the home page, **Then** it says that they have no
   accounts yet and that they can add one on the Accounts page.
4. **Given** an account with a balance of -₱30.00, **When** the user views its card, **Then** the balance is
   clearly shown as negative, by more than color alone.
5. **Given** the user has logged, edited, or deleted an entry or a transfer, **When** they return to the home
   page, **Then** every card shows the new balance.
6. **Given** 7 accounts, **When** the user opens the home page, **Then** it shows cards for the 4 that were added
   first and a "See more" button. Choosing that button opens the Accounts page, which lists all 7.
7. **Given** 4 accounts, **When** the user opens the home page, **Then** all 4 have a card and there is no "See
   more" button.

---

### User Story 4 - Transfer Money Between Accounts (Priority: P4)

A user who withdraws cash or tops up an e-wallet presses "Log", chooses "Transfer" instead of "Expense" or
"Income", and picks the account the money left and the one it went to. One balance goes down, the other goes up
by the same amount, and the Total Balance stays the same.

**Why this priority**: Without it, users would have to log a false expense and a false income. It needs at
least two accounts, and entries can be logged without it.

**Independent Test**: With "BPI" at ₱5,000.00 and "Wallet" at ₱200.00, transfer ₱1,000.00 from "BPI" to
"Wallet" and confirm balances of ₱4,000.00 and ₱1,200.00, with the same Total Balance and no new income or
expense.

**Acceptance Scenarios**:

1. **Given** "BPI" with ₱5,000.00 and "Wallet" with ₱200.00, **When** the user transfers ₱1,000.00 from "BPI"
   to "Wallet", **Then** they have ₱4,000.00 and ₱1,200.00, the Total Balance is unchanged, and a
   confirmation appears.
2. **Given** an expense dated yesterday, a transfer dated today at 9:00 AM, and income dated today at 10:00 AM,
   **When** the user views the Income/Expense page, **Then** the income is first, the transfer second, and the
   expense last. The transfer is marked as a transfer and shows both accounts, its amount, its date and time,
   and its note if present.
3. **Given** 10 saved entries, **When** the user logs a transfer and opens the home page, **Then** the transfer is
   first under "Recently added", marked as a transfer, and the entry that was added first is no longer there.
4. **Given** the form is open with "Transfer" selected, **When** the user picks the same account on both sides, or
   leaves out an account or the amount, and tries to save, **Then** nothing is saved, a message identifies each
   field to fix, and the entered values are kept.
5. **Given** exactly one account, **When** the user opens the form, **Then** they cannot choose "Transfer", and the
   form says that two accounts are needed for it.
6. **Given** "Wallet" with ₱200.00, **When** the user transfers ₱300.00 out of it, **Then** the transfer is
   saved and "Wallet" has -₱100.00, clearly shown as negative.
7. **Given** a saved transfer of ₱1,000.00, **When** the user edits it to ₱100.00, or deletes it and confirms,
   **Then** the balances of both accounts are corrected.
8. **Given** the form is open with "Expense" selected, an amount of 500, the category "Food", the account "BPI",
   and a note, **When** the user switches to "Transfer", **Then** the category is gone, "BPI" is chosen as "From",
   "To" is empty, and the amount and note are kept.

---

### User Story 5 - Correct or Remove an Account (Priority: P5)

A user who mistyped a name, or no longer uses an account, edits or removes it on the Accounts page.

**Why this priority**: It keeps the list tidy and correct, but the accounts can be used without it.

**Independent Test**: Rename an account that has entries, and confirm that the new name appears on every page
and that no balance has changed. Remove an account that was never used, and confirm that it is gone.

**Acceptance Scenarios**:

1. **Given** an account "Gcsh" with 5 entries, **When** the user renames it to "GCash", **Then** the new name
   appears on the Accounts page, on the home page, and on those 5 entries, and no balance changes.
2. **Given** an account of type "Cash", **When** the user changes its type to "Bank", **Then** the new type is
   shown everywhere, and its balance and entries are unchanged.
3. **Given** an account is being edited, **When** the user cancels after changing something, **Then** they are
   first asked whether to discard the changes, and the saved account is unchanged.
4. **Given** an account that no entry or transfer uses, **When** the user chooses to delete it and confirms,
   **Then** it is gone from every page.
5. **Given** an account with 3 entries and 1 transfer, **When** the user chooses to delete it, **Then** it is
   not deleted, and a message says that its 3 entries and 1 transfer have to be moved to another account or
   deleted first.
6. **Given** an account whose entries and transfers have all been moved or deleted, **When** the user chooses to
   delete it and confirms, **Then** it is gone from every page.

### Edge Cases

- **Name containing only spaces**: treated as missing.
- **Name over the length limit**: rejected with a message stating the limit.
- **Very long name or very large balance**: wraps or is shortened within its card or row. Nothing overlaps or
  is cut off without a sign, and screen readers get the whole name.
- **More than 4 accounts**: the home page shows the first 4 and "See more". The Accounts page shows all of them,
  and scrolls. The Total Balance still includes every account, so the cards alone may not add up to it.
- **One of the first 4 accounts deleted**: the next account in order takes its place on the home page.
- **Expense larger than the account's balance**: accepted, like any expense, and the account's balance is
  negative.
- **Entry edited so that both its account and amount change**: the old amount leaves the old account, and the
  new amount goes to the new one.
- **Transfer dated in the past**: accepted under the same rules as an entry. Balances always include every
  entry and transfer, whatever its date.
- **Transfer fee**: not part of the transfer. The user logs it as an expense of the account that paid it.
- **Save pressed repeatedly**: only one account or transfer is created.
- **App closes or power is lost during a transfer**: afterwards both balances include it, or neither does.
- **Account, entry, or transfer cannot be stored**: the user is told that it was not saved, and the form keeps
  its values.
- **Accounts are loading, or cannot be loaded**: the page says so and, after a failure, offers "Try again". It
  never says that there are no accounts, and never shows a zero balance.
- **Account in use with a balance of ₱0.00**: it still cannot be deleted, because its history would be lost.
- **"Cash" account created for existing entries**: it is an account like any other, and is never created again,
  even if it is renamed or deleted.
- **Last account deleted**: the Accounts page and the home page say again that there are no accounts, and
  nothing can be logged until one is added.
- **Form or delete question open**: the navigation bar cannot be used until it is closed, as on the
  Income/Expense page.

## Requirements *(mandatory)*

### Functional Requirements

**Accounts**

- **FR-001**: Users MUST be able to add any number of accounts, each with a name and exactly one type: Cash,
  E-wallet, or Bank. Both are required.
- **FR-002**: An account's name MUST have 1 to 50 characters, after removing surrounding spaces, and MUST be
  different from the names of all other accounts, ignoring upper and lower case.
- **FR-003**: Every new account MUST start with a balance of ₱0.00. There MUST NOT be a field for a starting
  balance. The form MUST say that money already in the account can be logged as income.
- **FR-004**: On the Accounts page, users MUST be able to change the name and type of any account. Entries and
  transfers MUST stay with the account and show its new name.
- **FR-005**: On the Accounts page, users MUST be able to delete an account that no entry or transfer uses, after
  a confirmation that shows its name and type. The system MUST NOT delete an account in use, whatever its balance. It MUST say how
  many entries and transfers use it, and that they have to be moved to another account or deleted first.
- **FR-006**: The balance of an account MUST be calculated, exact to two decimal places, as its income and
  incoming transfers minus its expenses and outgoing transfers. Users MUST NOT be able to set it directly. It
  MAY be negative.
- **FR-007**: The Total Balance MUST always equal the sum of the balances of all accounts.

**Accounts page**

- **FR-008**: The navigation bar MUST have an "Accounts" button with an icon, which opens the Accounts page. It
  MUST look and behave like the "Income/Expense" button in every form of the bar.
- **FR-009**: The Accounts page MUST list every account with its name, type, and balance, in the order in which
  they were added. Types MUST be distinguishable by more than color alone.
- **FR-010**: When there are no accounts, the page MUST say so. An "Add account" button MUST be on the page
  whether or not there are accounts, and MUST be its main action.
- **FR-011**: Adding and editing MUST use a form in the middle of the window, with the same rules as the form
  for entries for errors, focus, unsaved changes, and confirmations.

**Entries**

- **FR-012**: Every new entry MUST belong to exactly one account. The form for entries MUST have a required
  account field that lists every account with its balance. It MUST start empty, unless there is only one
  account, which MUST then be chosen already.
- **FR-013**: The system MUST NOT save an entry without an account, however it is submitted.
- **FR-014**: When there are no accounts, the Income/Expense page MUST NOT let users open the form for a new
  entry. It MUST say that an account is needed first and offer a way to the Accounts page.
- **FR-015**: Users MUST be able to change the account of a saved entry.
- **FR-016**: Entries MUST show the name of their account wherever they are listed, and in the question before
  they are deleted.
- **FR-017**: No existing entry may be lost or changed in type, amount, category, note, or date and time when
  this feature is introduced, and the Total Balance MUST stay the same. If there are any, the system MUST create
  one account named "Cash", of type Cash, that holds all of them. This MUST happen only once, without any action
  by the user, and MUST be either fully applied or not applied. Without existing entries, no account is created.

**Home page**

- **FR-018**: The home page MUST show a card for each of the first 4 accounts, in the order in which they were
  added, with its name, type, and balance. In wide windows, the cards MUST be next to the Total Balance. In narrow
  ones, they MUST be directly below it. The UI contract sets the width at which this changes. When there are more than 4 accounts, a "See more" button MUST be with the
  cards and MUST open the Accounts page. Otherwise, it MUST NOT be shown.
- **FR-019**: Each account's card MUST be smaller than the Total Balance's, and its balance MUST have smaller
  text, so that the Total Balance stays the most prominent.
- **FR-020**: When there are no accounts, the home page MUST say so and that they can be added on the Accounts
  page.
- **FR-021**: The home page MUST only display accounts, with no action on them. "See more" only changes the page.

**Transfers**

- **FR-022**: The form that the "Log" button opens MUST offer "Transfer" as a third choice next to "Expense" and
  "Income", and MUST still start on "Expense". A transfer has the account it comes from ("From"), a different
  account it goes to ("To"), and an amount, all required, and an optional note and date and time. It has no
  category. The amount, note, and date and time MUST follow the same rules as for entries.
- **FR-036**: When the user switches the form to "Transfer", the category MUST be cleared, the chosen account MUST
  become "From", and the amount, note, and date and time MUST be kept. When they switch back, "From" MUST become
  the account and "To" MUST be cleared.
- **FR-037**: A saved transfer MUST stay a transfer, and a saved entry MUST NOT become one. When editing, the form
  MUST NOT offer that switch. Users delete the wrong one and log it again.
- **FR-023**: A transfer MUST lower one balance and raise the other by the same amount, as a single action that
  is either fully applied or not applied. It MUST NOT change the Total Balance or count as income or an
  expense.
- **FR-024**: A transfer that is larger than the balance of the account it comes from MUST be accepted.
- **FR-025**: With fewer than two accounts, users MUST NOT be able to choose "Transfer", and the form MUST say why.
- **FR-026**: The list on the Income/Expense page MUST include saved transfers, ordered together with entries by
  date and time, newest first, and by most recently added when these are the same. Each transfer MUST show both
  accounts and which way the money went, its amount, its date and time, and its note if present. It MUST be
  marked as a transfer and be distinguishable from income and expenses by more than color alone. The newest 100
  shown at first, and each 100 more, MUST count entries and transfers together.
- **FR-027**: From that list, users MUST be able to edit every field of a transfer under the same rules as a new
  one, and to delete it after a confirmation that shows both accounts, its amount, and its date and time. Both
  balances MUST be corrected.
- **FR-028**: "Recently added" on the home page MUST list the 10 most recently added items, entries and transfers
  together, last added first. Transfers MUST look the same there as on the Income/Expense page, except that long
  notes are shortened as for entries and there are no actions on them.

**General**

- **FR-029**: Every balance, on every page, MUST be up to date after an account, entry, or transfer is added,
  edited, or deleted, without the user refreshing it. It MUST NOT change when an action is rejected, cancelled,
  or fails.
- **FR-030**: Accounts and transfers MUST remain available after the app is closed and reopened.
- **FR-031**: While accounts or transfers are loading, the system MUST say so. If loading fails, it MUST show an
  error and a way to try again, and MUST NOT show an empty list or a zero balance.
- **FR-032**: Finished actions MUST be confirmed by a notification that names the account, or shows the amount
  and both accounts of a transfer.
- **FR-033**: Everything in this feature MUST be fully usable at every window width from 360 pixels and window
  height from 480 pixels up, with no horizontal scrolling, clipping, or unintended overlap.
- **FR-034**: Every action MUST be possible with the keyboard alone, with visible focus. Errors, confirmations,
  and page changes MUST be announced to screen readers. The feature MUST meet WCAG 2.1 level AA and follow the
  project's design rules.
- **FR-035**: The feature MUST work on Windows, macOS, and Linux desktops.

### Changes to Earlier Features

These replace rules in [Log Income and Expenses](../001-log-income-expenses/spec.md) (001) and
[Home Page](../002-home-page/spec.md) (002). All other rules there still apply.

| Earlier rule | Now |
|---|---|
| 002 FR-010: the navigation bar has exactly one page button | It has two: "Income/Expense" and "Accounts" |
| 002 FR-002: the list is directly below the Total Balance | The accounts are beside or below the Total Balance, and the list is below both |
| 002 FR-003: "Recently added" lists the last 10 entries | It lists the last 10 entries and transfers together |
| 002 FR-006: without entries, the home page invites the user to log one | Without accounts, it first invites them to add an account |
| 001 FR-001: the form logs income or an expense | It also logs a transfer |
| 001 FR-002 and FR-010: the fields of the form, and all of them start empty | There is also an account field, which is already filled in when there is only one account |
| 001 FR-013: the list shows entries | It shows entries and transfers together |
| 001 FR-019 and FR-020: what can be edited, and what is shown before deleting | Both include the account |

### Key Entities

- **Account**: A place where the user keeps money. Has a unique name and a type (Cash, E-wallet, or Bank). Its
  balance is calculated from its entries and transfers.
- **Entry**: One record of money received or spent. Now also belongs to exactly one account.
- **Transfer**: One movement of money between two different accounts. Has an amount, an optional note, and the
  date and time it occurred.
- **Total Balance**: The sum of the balances of all accounts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users who have not used the feature before can add their first account in under 30 seconds, from
  opening the Accounts page to the confirmation.
- **SC-002**: Users who have made a transfer before can record another in under 20 seconds, from an open, empty
  form to the confirmation.
- **SC-003**: At least 90% of first-time users can add an account, log an expense to it, and transfer money to a
  second account without help, measured with at least 10 people who are told only what to achieve.
- **SC-004**: The balances of all accounts add up exactly to the Total Balance in 100% of checks, including
  after adding, editing, and deleting entries and transfers, and after a restart.
- **SC-005**: 100% of entries saved after this feature is introduced belong to an account.
- **SC-006**: 100% of the entries that existed before this feature are still there afterwards, with the same
  Total Balance.
- **SC-007**: With 10,000 entries, 1,000 transfers, and 20 accounts, every saved change is reflected in all
  balances within 1 second, and the home page appears within 2 seconds of starting the app.
- **SC-008**: Users see the balances of their first 4 accounts on opening the app, without choosing anything, and
  reach all others in one action.

## Assumptions

- The app still has a single user on one device, and all accounts are in Philippine pesos.
- Pocket only records money. It does not connect to banks or e-wallets, and a transfer does not move real money.
- The three types are fixed. Creating types is out of scope, as are credit cards, loans, and other debts.
- Account numbers and other bank details are not asked for or stored.
- Accounts may go below zero, as the Total Balance already can, so that a missing entry never stops users from
  recording what happened.
- Money already in an account is logged as income, as in feature 001, accepting that it counts as income in any
  later reports.
- Archiving or hiding accounts, and moving all entries of an account at once, are out of scope. Entries are moved
  by editing them one at a time.
- The Income/Expense page keeps its name in this feature, although it also lists transfers. Renaming it to
  "Transactions" is expected in a later feature and is out of scope.
- Fees, repeated transfers, and transfers to other people are out of scope. Money sent to someone else is an
  expense.
- Filtering entries by account, a page for each account, custom icons or colors, and changing the order of
  accounts are out of scope.
