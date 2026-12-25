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
- Q: Does Pocket keep a copy of the data before it moves existing entries into "Cash"? → A: No. The change is fully applied or not applied, and older versions cannot open the data afterwards.
- Q: Does Pocket tell users that it created "Cash"? → A: No. Its card and the entries show it, and the release notes explain it.
- Q: What does the home page offer when there are no accounts? → A: The same "Go to Accounts" button as the Income/Expense page.
- Q: What color does the amount of a transfer have in a notification? → A: None, because it is neither income nor an expense. The design rules now say so.
- Q: How do the cards on the home page fill their space when there are fewer than 4? → A: Without a gap, in at most two rows. One account fills all of it, two have a row each, and the third of three fills the second row. This replaces the rule that a card is at most half as wide as the Total Balance's.
- Q: Can an expense be logged to an account with a balance of ₱0.00 or less? → A: No, whatever its type. The form says that the account is empty as soon as it is chosen, and cannot be saved with it.
- Q: And an expense that is larger than the balance? → A: It is refused too, with the most that the account has.
- Q: Does this also hold for the account a transfer comes from? → A: Yes. The account it goes to may be empty.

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
8. **Given** accounts are still loading, **When** the user opens any page, **Then** it says that it is loading,
   and does not say that there are none or show a balance.
9. **Given** accounts could not be loaded, **When** the user opens any page, **Then** it shows an error and "Try
   again", and choosing that loads them on every page.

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
11. **Given** entries that were logged before accounts existed, **When** moving them into "Cash" fails, **Then**
    every page shows an error and "Try again", nothing can be logged, and no entry has changed. **When** the user
    tries again and it works, **Then** the result is the same as in scenario 8.

---

### User Story 3 - See My Accounts on the Home Page (Priority: P3)

A user opens Pocket and sees how much they have in total and, next to it, how much of that is in each
account.

**Why this priority**: It answers "where is my money?" at a glance, but the same balances can already be
seen on the Accounts page.

**Independent Test**: With three accounts, open the app and confirm that each has a card beside the Total
Balance, with smaller text, and that the balances add up to the Total Balance. Add two more, and confirm
that only four have a card and that "See more" opens the Accounts page.

**Acceptance Scenarios**:

1. **Given** three accounts, **When** the user opens the home page in a window 1000 pixels wide, **Then** each
   account has its own card next to the Total Balance, showing its name, type, and balance. The cards fill
   that space without a gap, and their text is smaller than the Total Balance's.
2. **Given** three accounts, **When** the user opens the home page in a window 360 pixels wide, **Then** the cards
   are below the Total Balance and above "Recently added".
3. **Given** there are no accounts, **When** the user opens the home page, **Then** it says that they have no
   accounts yet and that they can add one on the Accounts page, and "Go to Accounts" opens that page.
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
6. **Given** "Wallet" with ₱200.00, **When** the user tries to transfer ₱300.00 out of it, **Then** nothing is
   saved, a message says that it has only ₱200.00, and the entered values are kept. A transfer of ₱200.00 is saved
   and leaves ₱0.00, after which "Wallet" can no longer be used as "From" but can be used as "To".
7. **Given** a saved transfer of ₱1,000.00, **When** the user edits it to ₱100.00, or deletes it and confirms,
   **Then** the balances of both accounts are corrected.
8. **Given** the form is open with "Expense" selected, an amount of 500, the category "Food", the account "BPI",
   and a note, **When** the user switches to "Transfer", **Then** the category is gone, "BPI" is chosen as "From",
   "To" is empty, and the amount and note are kept.
9. **Given** the form is open with "Transfer" selected, an amount of 500, "BPI" as "From", and "Wallet" as "To",
   **When** the user switches to "Income", **Then** "BPI" is the account, "Wallet" is no longer chosen, the category
   is empty, and the amount is kept.
10. **Given** a saved transfer, a saved expense, and saved income, **When** the user edits each, **Then** the form
    does not let them turn the transfer into an entry, or an entry into a transfer.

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
- **Very large balance**: wraps within its card or row, and is never shortened there.
- **Very long name**: shortened to one line ending with "…" on the cards, and wraps in full on the Accounts page
  and in lists. Nothing overlaps, and screen readers always get the whole name.
- **Account too long for the closed field in the form**: its name and balance end with "…" there. Screen readers get
  all of it, and the Accounts page shows it in full.
- **More than 4 accounts**: the home page shows the first 4 and "See more". The Accounts page shows all of them,
  and scrolls. The Total Balance still includes every account, so the cards alone may not add up to it.
- **One of the first 4 accounts deleted**: the next account in order takes its place on the home page.
- **Expense or transfer larger than the account's balance**: refused, with the most that the account has (FR-041).
- **Only account is empty**: it is still chosen already, so the form says from the start that it is empty. Switching
  to "Income" removes that message.
- **Account that is already negative**, for example "Cash" after the upgrade: its saved expenses and transfers can
  still be corrected, as long as they do not take more from it than before.
- **Income deleted, lowered, or moved after it was spent**: accepted, and the account's balance is negative.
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
- **FR-002**: An account's name MUST be a single line. Surrounding spaces MUST be removed, and each run of spaces
  or line breaks inside it MUST become one space. What is left MUST have 1 to 50 characters, counted as in notes
  (001 FR-006), and MUST be different from the names of all other accounts, ignoring upper and lower case. Names
  that look the same but store an accented letter in different ways count as different. This is rare and does no
  harm.
- **FR-003**: Every new account MUST start with a balance of ₱0.00. There MUST NOT be a field for a starting
  balance. The form MUST say that money already in the account can be logged as income.
- **FR-004**: On the Accounts page, users MUST be able to change the name and type of any account. Entries and
  transfers MUST stay with the account and show its new name. *(Extended by
  [004 FR-001](../004-edit-account-balance/spec.md): they can also change its balance.)*
- **FR-005**: On the Accounts page, users MUST be able to delete an account that no entry or transfer uses, after
  a confirmation that shows its name and type. The system MUST NOT delete an account in use, whatever its balance. It MUST say how
  many entries and transfers use it, and that they have to be moved to another account or deleted first. *(Extended by
  [004 FR-019](../004-edit-account-balance/spec.md): balance adjustments use an account too, and by
  [006 FR-022](../006-track-loans/spec.md): so do loans and their payments.)*
- **FR-006**: The balance of an account MUST be calculated, exact to two decimal places, as its income and
  incoming transfers minus its expenses and outgoing transfers. Users MUST NOT be able to set it directly. It
  MAY be negative, although new expenses and transfers cannot make it so (FR-041). Balances and the Total Balance MUST be exact up to at least ₱11,000,000,000,000.00 above or
  below zero, which covers the 11,000 entries and transfers of SC-007 at the largest amount. A negative balance
  MUST have a minus sign everywhere, including the cards, the Accounts page, and the form, so that color is never
  its only sign. *(Changed by [004 FR-020](../004-edit-account-balance/spec.md): users can set it in the edit form, and
  balance adjustments are part of it. Extended by [006 FR-018](../006-track-loans/spec.md): so are borrowing, lending, and
  payments of loans.)*
- **FR-007**: The Total Balance MUST always equal the sum of the balances of all accounts.

**Accounts page**

- **FR-008**: The navigation bar MUST have an "Accounts" button with an icon, which opens the Accounts page. It
  MUST look and behave like the "Income/Expense" button in every form of the bar. *(Extended by
  [005 FR-001](../005-plan-budgets/spec.md): after it comes "Budget".)*
- **FR-009**: The Accounts page MUST list every account with its name, type, and balance, in the order in which
  they were added. Types MUST be distinguishable by more than color alone.
- **FR-010**: When there are no accounts, the page MUST say so. An "Add account" button MUST be on the page
  whether or not there are accounts, and MUST be its main action.
- **FR-011**: Adding and editing MUST use a form in the middle of the window, with the same rules as the form
  for entries for errors, focus, unsaved changes, and confirmations. The form for a new account MUST start with an
  empty name and no type chosen.

**Entries**

- **FR-012**: Every new entry MUST belong to exactly one account. The form for entries MUST have a required
  account field that lists every account with its balance. It MUST start empty, unless there is only one
  account, which MUST then be chosen already. The balance is the saved one, as on every other page, so when an entry
  or transfer is edited, it still includes the old values of that one.
- **FR-013**: The system MUST NOT save an entry without an account, however it is submitted.
- **FR-014**: When there are no accounts, the Income/Expense page MUST NOT let users open the form for a new
  entry. It MUST say that an account is needed first and offer a "Go to Accounts" button that opens the Accounts
  page. While accounts are loading or could not be loaded, it is not known whether there are any, so "Log" and "Go to
  Accounts" MUST NOT be shown on any page. FR-031 says what is shown instead.
- **FR-015**: Users MUST be able to change the account of a saved entry.
- **FR-016**: Entries MUST show the name of their account wherever they are listed, and in the question before
  they are deleted.
- **FR-017**: No existing entry may be lost or changed in type, amount, category, note, or date and time when
  this feature is introduced, and the Total Balance MUST stay the same. If there are any, the system MUST create
  one account named "Cash", of type Cash, that holds all of them. This MUST happen only once, without any action
  by the user, and MUST be either fully applied or not applied. Without existing entries, no account is created.
  - If it fails, every page MUST show the same error and "Try again" as for saved data that cannot be opened
    (001 FR-012). Nothing has changed then, and nothing can be logged. Trying again or restarting the app MUST
    repeat it.
  - The system does not make a copy of the data first.
  - Older versions of the app cannot open the data afterwards. They MUST say that it cannot be opened, and leave it
    unchanged.
  - The app does not show a message about "Cash". The release notes MUST say, before users update, that their
    entries will be in "Cash", that they can rename it, and that they cannot go back to an older version.

**Home page**

- **FR-018**: The home page MUST show a card for each of the first 4 accounts, in the order in which they were
  added, with its name, type, and balance. The cards MUST be next to the Total Balance when the page area, which is
  the window without the navigation bar and the page's margins, is at least 672 pixels wide. That is a window of
  about 928 pixels with the full bar, or 768 with the strip. Otherwise, they MUST be directly below it. When there
  are more than 4 accounts, a "See more" button MUST be with the cards and MUST open the Accounts page. Otherwise,
  it MUST NOT be shown. The button is the only sign that the cards are not all of the accounts.
  The cards MUST fill their space without a gap: one card fills all of it, two have a row each, three have two in
  the first row and one that fills the second, and four are 2 by 2. Two rows MUST be equally high.
- **FR-019**: Each account's card MUST NOT be wider than the Total Balance's, whether it is beside or below
  it, and its balance MUST have smaller text, so that the Total Balance stays the most prominent.
- **FR-020**: When there are no accounts, the home page MUST say so and that they can be added on the Accounts
  page, and MUST offer the same "Go to Accounts" button as the Income/Expense page (FR-014).
- **FR-021**: The home page MUST only display accounts, with no action on them. "See more" and "Go to Accounts" only
  change the page. *(Changed by [004 FR-011](../004-edit-account-balance/spec.md): pressing a card opens the Accounts
  page with focus on its account.)*

**Transfers**

- **FR-022**: The form that the "Log" button opens MUST offer "Transfer" as a third choice next to "Expense" and
  "Income", and MUST still start on "Expense". A transfer has the account it comes from ("From"), a different
  account it goes to ("To"), and an amount, all required, and an optional note and date and time. It has no
  category. The amount, note, and date and time MUST follow the same rules as for entries.
- **FR-036**: When the user switches the form to "Transfer", the category MUST be cleared, the chosen account MUST
  become "From", and the amount, note, and date and time MUST be kept. When they switch back, "From" MUST become
  the account and "To" MUST be cleared. Both ways, error messages of the category and the account fields MUST
  disappear, and those of the amount, note, and date and time MUST stay.
- **FR-037**: A saved transfer MUST stay a transfer, and a saved entry MUST NOT become one. When editing, the form
  MUST NOT offer that switch. Users delete the wrong one and log it again.
- **FR-023**: A transfer MUST lower one balance and raise the other by the same amount, as a single action that
  is either fully applied or not applied. It MUST NOT change the Total Balance or count as income or an
  expense.
- **FR-024**: A transfer MUST NOT take more than the account it comes from has (FR-041). The account it goes to MAY have
  any balance.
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
  notes are shortened as for entries and there are no actions on them. *(FR-026 and FR-028 are extended by
  [004 FR-016](../004-edit-account-balance/spec.md): both lists also show balance adjustments, and by
  [006 FR-021](../006-track-loans/spec.md): also borrowing, lending, and payments of loans.)*

**Enough money**

- **FR-041**: An expense or transfer MUST NOT be saved when it takes more from an account than its balance. This holds for
  every type of account, and is checked against the saved data at that moment.
  - When the chosen account has ₱0.00 or less, the form MUST say so beside the account as soon as it is chosen, and
    saving MUST be refused.
  - When the account has less than the amount, saving MUST be refused with a message beside the amount that gives the
    most that can be entered.
  - When editing, the limit is what the account would have without the saved entry or transfer. An edit that takes no
    more from the same account than before MUST always be accepted.
  - Income, deleting, and the account a transfer goes to have no such limit.

**General**

- **FR-029**: Every balance, on every page, MUST be up to date after an account, entry, or transfer is added,
  edited, or deleted, without the user refreshing it. It MUST NOT change when an action is rejected, cancelled,
  or fails.
- **FR-030**: Accounts and transfers MUST remain available after the app is closed and reopened. Adding, editing,
  or deleting an account, an entry, or a transfer MUST be either fully applied or not applied, also when the app
  stops during it.
- **FR-039**: If adding, editing, or deleting an account or a transfer fails, the system MUST say so, leave what is
  saved unchanged, and keep the values in the form. If the account or transfer no longer exists, it MUST say so and
  update what the page shows. If the action succeeds but the balances cannot be refreshed, it MUST say that the
  change was saved and offer "Try again", and MUST NOT show old balances.
- **FR-040**: Two open Pocket windows are not kept in sync. The system MUST check every action against the saved data
  at that moment, so that a window with old information can never save to a deleted account, use a taken name, or
  delete an account in use. It shows the usual message instead, and updates the accounts that the window shows. If the
  account chosen in the form is gone, that choice MUST be cleared, and all other values MUST be kept.
- **FR-031**: While accounts or transfers are loading, the system MUST say so. If loading fails, it MUST show an
  error and a way to try again, and MUST NOT show an empty list or a zero balance.
- **FR-032**: Finished actions MUST be confirmed by a notification that names the account, or shows the amount
  and both accounts of a transfer. The amount of a transfer MUST have the normal text color, because green and red
  are only for income and expenses. *(Extended by [004 FR-008](../004-edit-account-balance/spec.md): it also shows a
  changed balance.)*
- **FR-033**: Everything in this feature MUST be fully usable at every window width from 360 pixels and window
  height from 480 pixels up, with no horizontal scrolling, clipping, or unintended overlap.
- **FR-034**: Every action MUST be possible with the keyboard alone, with visible focus. Errors, confirmations,
  and page changes MUST be announced to screen readers. The feature MUST meet WCAG 2.1 level AA and follow the
  project's design rules.
  - When the user switches to or from "Transfer", focus MUST stay on the chosen type, the fields that change MUST
    come after it, and screen readers MUST be told which fields the form now asks for.
  - After an account is deleted, focus MUST move to the "Accounts" panel of the Accounts page. The panel is there
    with and without accounts, so this also holds for the last one.
- **FR-035**: The feature MUST work on Windows, macOS, and Linux desktops.
- **FR-038**: The exact texts, sizes, and behavior in the [UI contract](./contracts/ui.md), and the messages in the
  [command contract](./contracts/tauri-commands.md#messages), are part of these requirements. In text that users
  see, one item or a number of items is called an "entry" only when it is income or an expense, and a "transfer"
  otherwise. Only text about the list or the form as a whole, such as "Entries", "New entry", and "Loading your
  entries…", uses "entry" for both.

### Changes to Earlier Features

These replace rules in [Log Income and Expenses](../001-log-income-expenses/spec.md) (001) and
[Home Page](../002-home-page/spec.md) (002). All other rules there still apply.

| Earlier rule | Now |
|---|---|
| 002 FR-010: the navigation bar has exactly one page button | It has three: "Home", "Income/Expense", and "Accounts" |
| 002 FR-002: the list is directly below the Total Balance | The accounts are beside or below the Total Balance, and the list is below both |
| 002 FR-003: "Recently added" lists the last 10 entries | It lists the last 10 entries and transfers together |
| 002 FR-004: each listed entry shows its type, amount, category, date and time, and note | It also shows its account. A transfer shows both accounts and no category. |
| 002 FR-006: without entries, the home page invites the user to log one | Without accounts, it invites them to add one instead, and "Go to Accounts" opens the Accounts page |
| 002 FR-013: everything that was possible on the Income/Expense page stays possible | Logging needs an account first. Everything else stays possible. |
| 002 FR-026: all text says "entry" or "entries" | A transfer is called a "transfer" (FR-038) |
| 002 FR-008, FR-020, and FR-028: loading, failures, window sizes, and filling the space, on both pages | The same on all three pages |
| 001 FR-001: the form logs income or an expense | It also logs a transfer |
| 001 FR-002 and FR-010: the fields of the form, and all of them start empty | There is also an account field, which is already filled in when there is only one account |
| 001 FR-005: switching the type clears only the category | Still so between income and expense. Switching to or from "Transfer" also changes the account fields (FR-036). |
| 001 FR-010: a confirmation shows the entry's type and amount in green or red | Still so for income and expenses. For a transfer or an account, see FR-032. |
| 001 Story 2 and its edge case: an expense that exceeds the income is accepted, and the Total Balance becomes negative | It is refused when the account has less (FR-041). The Total Balance can still become negative when income is deleted or changed. |
| 001 FR-013: the list shows entries | It shows entries and transfers together |
| 001 FR-019 and FR-020: what can be edited, and what is shown before deleting | Both include the account. A transfer cannot become income or an expense, or the other way round (FR-037). |
| 001 FR-030: the "Log" button is always above the list | Only once it is known that there is an account (FR-014) |

### Key Entities

- **Account**: A place where the user keeps money. Has a unique name and a type (Cash, E-wallet, or Bank). Its
  balance is calculated from its entries and transfers.
- **Entry**: One record of money received or spent. Now also belongs to exactly one account.
- **Transfer**: One movement of money between two different accounts. Has an amount, an optional note, and the
  date and time it occurred.
- **Total Balance**: The sum of the balances of all accounts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 90% of users who have not used the feature before can add their first account in under 30
  seconds, from opening the Accounts page to the confirmation. This is measured with the same people as SC-003.
- **SC-002**: At least 90% of users who have made a transfer before can record another in under 20 seconds, from an
  open, empty form to the confirmation. This is measured with the same people, after they have done SC-003.
- **SC-003**: At least 90% of first-time users can add an account, log an expense to it, and transfer money to a
  second account without help, measured with at least 10 people who are told only what to achieve.
- **SC-004**: The balances of all accounts match a separate calculation exactly, and add up exactly to the Total
  Balance, in 100% of checks. There is a check after each of at least 1,000 random additions, edits, and deletions
  of entries and transfers, after a restart, and after existing entries are moved into "Cash".
- **SC-005**: 100% of entries saved after this feature is introduced belong to an account.
- **SC-006**: 100% of the entries that existed before this feature are still there afterwards, with the same type,
  amount, category, note, and date and time, and with the same Total Balance.
- **SC-007**: With 10,000 entries, 1,000 transfers, and 20 accounts, every saved change is reflected in all
  balances within 1 second, and the home page appears within 2 seconds of starting the app. This includes the first
  start with this feature, when 10,000 existing entries are moved into "Cash". The start is measured as in 002
  SC-002.
- **SC-008**: Users see the balances of their first 4 accounts on opening the app, without choosing anything, and
  reach all others in one action. In a window of the size in which the app opens (1000 by 760 pixels), they do not
  have to scroll to see them. In smaller windows, they may have to.

## Assumptions

- The app still has a single user on one device, and all accounts are in Philippine pesos.
- Pocket only records money. It does not connect to banks or e-wallets, and a transfer does not move real money.
- The three types are fixed. Creating types is out of scope, as are credit cards, loans, and other debts. *(Changed by
  [006](../006-track-loans/spec.md): loans have a page of their own. They are still not a type of account.)*
- Account numbers and other bank details are not asked for or stored.
- Users log income before they spend it. Someone who forgot to do so has to log the missing income first (FR-041).
- Accounts may still go below zero when saved income is deleted or changed, so that mistakes can always be corrected.
- Money already in an account is logged as income, as in feature 001, accepting that it counts as income in any
  later reports.
- Archiving or hiding accounts, and moving all entries of an account at once, are out of scope. Entries are moved
  by editing them one at a time. This is acceptable for users with a long history, because they do not have to move
  old entries: they can rename "Cash", or correct today's balances with one transfer out of it.
- Making a copy of the data before existing entries are moved is out of scope, like all backups in feature 001.
- The Income/Expense page keeps its name in this feature, although it also lists transfers. Renaming it to
  "Transactions" is expected in a later feature and is out of scope.
- Fees, repeated transfers, and transfers to other people are out of scope. Money sent to someone else is an
  expense.
- Filtering entries by account, a page for each account, custom icons or colors, and changing the order of
  accounts are out of scope.
