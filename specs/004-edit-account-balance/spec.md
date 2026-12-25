# Feature Specification: Edit Account Balances

**Feature Branch**: `004-edit-account-balance`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "I want the accounts to be editable directly so that the user can directly change the balance in scenarios where they lost track. It must not allow an input of negative balance. The total balance itself cannot be editable. Clicking on an account in the homepage should direct the user to the accounts page and opens up the edit form where they can edit the balance as well."

This builds on [Manage Accounts](../003-manage-accounts/spec.md) (003). A "balance adjustment" is the record that
Pocket keeps when a user changes the balance of an account directly.

## Clarifications

### Session 2026-12-23

- Q: When a user changes a balance directly, how does Pocket show the difference? → A: As a balance adjustment in the lists, with its account and date. It is neither income nor an expense, and can be deleted to undo it.
- Q: What does pressing an account's card on the home page do? → A: It only opens the Accounts page, with keyboard focus already on that account. It does not open the edit form. This replaces that part of the original description.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Correct the Balance of an Account (Priority: P1)

A user counts the cash in their wallet and finds ₱350.00, but Pocket says ₱500.00. They do not remember what they
spent. On the Accounts page, they edit "Wallet", change its balance to 350, and save. Pocket and the wallet agree
again.

**Why this priority**: This is the purpose of the feature. Without it, users have to work out the difference
themselves and log a made-up expense or income.

**Independent Test**: With "Wallet" at ₱500.00 and "GCash" at ₱1,000.00, edit "Wallet" to 350, and confirm that it has
₱350.00, "GCash" still has ₱1,000.00, and the Total Balance is ₱1,350.00, including after a restart.

**Acceptance Scenarios**:

1. **Given** "Wallet" with ₱500.00, **When** the user opens its edit form, **Then** the form shows its name, its type,
   and a balance of 500.00 that can be changed.
2. **Given** "Wallet" with ₱500.00 and "GCash" with ₱1,000.00, **When** the user changes the balance of "Wallet" to 350
   and saves, **Then** the form closes, a confirmation appears, "Wallet" has ₱350.00, "GCash" is unchanged, and the
   Total Balance goes from ₱1,500.00 to ₱1,350.00.
3. **Given** "Wallet" with ₱500.00, **When** the user changes its balance to 620.50 and saves, **Then** "Wallet" has
   ₱620.50 and the Total Balance is ₱120.50 higher.
4. **Given** the edit form is open, **When** the user enters -50 as the balance and tries to save, **Then** nothing is
   saved, a message beside the balance says that it cannot be negative, and the entered values are kept.
5. **Given** "Wallet" with ₱500.00, **When** the user changes its balance to 0 and saves, **Then** "Wallet" has ₱0.00.
6. **Given** the edit form is open, **When** the user clears the balance, or enters something that is not an amount,
   and tries to save, **Then** nothing is saved and a message beside the balance says what to enter.
7. **Given** the edit form is open, **When** the user changes only the name or type and saves, **Then** the balance stays
   the same and no balance adjustment is recorded.
8. **Given** the user has changed the balance in the form, **When** they cancel, **Then** they are first asked whether
   to discard the changes, and the saved balance is unchanged.
9. **Given** "Cash" with -₱30.00, **When** the user renames it without changing the balance, **Then** the new name is
   saved and the balance is still -₱30.00. **When** they change the balance to 200, **Then** it has ₱200.00.

---

### User Story 2 - Go to an Account from the Home Page (Priority: P2)

A user sees on the home page that the balance of "GCash" is wrong. They press its card. The Accounts page opens with
keyboard focus already on "GCash", so they can see at once which account it is and go on to edit it.

**Why this priority**: It saves users from looking for the account again, but the Accounts page can also be reached from
the navigation bar.

**Independent Test**: With two accounts, press the card of the second on the home page, and confirm that the Accounts
page is open without a form, and that the second account has keyboard focus.

**Acceptance Scenarios**:

1. **Given** the home page shows "Wallet" and "GCash", **When** the user presses the card of "GCash", **Then** the
   Accounts page opens, "Accounts" is marked as the current page, "GCash" in the list has visible keyboard focus, and no
   form is open.
2. **Given** the Accounts page was opened from the card of "GCash", **When** the user presses Tab once and then Enter,
   **Then** the edit form of "GCash" opens.
3. **Given** the home page is open, **When** the user reaches a card with the keyboard and presses Enter or Space,
   **Then** the same happens as when pressing it with the mouse.
4. **Given** a window in which the account is outside the visible part of the list, **When** the user presses its card,
   **Then** the list is scrolled so that the account can be seen.
5. **Given** the home page is open, **When** the user presses the Total Balance, **Then** nothing happens. It does not
   look like something that can be pressed, and cannot be reached with the keyboard.
6. **Given** more than 4 accounts, **When** the user chooses "See more" or "Accounts" in the navigation bar, **Then** the
   Accounts page opens as before, without focus on an account.

---

### User Story 3 - See and Undo Balance Adjustments (Priority: P3)

A user looks through their entries and wonders why the balance of "Wallet" dropped. The list shows a balance adjustment
of -₱150.00. They later remember that the money went to groceries, so they delete the adjustment and log the expense.

**Why this priority**: It keeps the history complete and lets users repair a mistake, but correcting a balance is
already useful without it.

**Independent Test**: Change "Wallet" from ₱500.00 to ₱350.00, confirm that a balance adjustment of -₱150.00 is listed,
delete it, and confirm that "Wallet" has ₱500.00 again.

**Acceptance Scenarios**:

1. **Given** "Wallet" was changed from ₱500.00 to ₱350.00, **When** the user opens the home page or the Income/Expense
   page, **Then** the list shows a balance adjustment with "Wallet", -₱150.00, and the date and time of the change. It
   is marked as neither income nor an expense.
2. **Given** "Wallet" was changed from ₱350.00 to ₱500.00, **When** the user views the list, **Then** the balance
   adjustment shows +₱150.00.
3. **Given** a saved balance adjustment of -₱150.00 and a "Wallet" with ₱350.00, **When** the user chooses to delete the
   adjustment on the Income/Expense page and confirms, **Then** it is gone from every list, "Wallet" has ₱500.00, and
   the Total Balance is ₱150.00 higher.
4. **Given** a saved balance adjustment, **When** the user views it on the Income/Expense page, **Then** there is a way
   to delete it but not to edit it.
5. **Given** an account that only balance adjustments use, **When** the user chooses to delete the account, **Then** it
   is not deleted, and a message says how many balance adjustments have to be deleted first.

### Edge Cases

- **Balance entered with commas or without decimals**, such as "1,250" or "1250.5": accepted under the same rules as the
  amount of an entry.
- **Negative balance pasted into the field**: not accepted. The field keeps its text, and gives the usual message for pasted
  text that is not an amount.
- **Same balance written differently**, such as "500" for 500.00: not a change, so no balance adjustment is recorded.
- **Account that is already negative**: the form shows its negative balance. Leaving it as it is does not stop the user
  from saving a new name or type. Any other balance has to be ₱0.00 or more.
- **Account with more than the highest balance that can be entered**: its balance can also stay as it is, but not be
  changed to another one above the limit.
- **Balance changed several times**: each change is its own balance adjustment.
- **Older entry edited or deleted after an adjustment**: the balance changes by the difference, as always. The
  adjustment stays as it is, so the balance may no longer be the one that the user entered.
- **Balance adjustment deleted after the added money was spent**: accepted, and the balance is negative, as when income
  is deleted (003).
- **Balance changed in another window while the form is open**: when the amount in the field is still the
  one that the form opened with, the other change stays, also if the user typed it again. When it is a different amount,
  the account ends up with exactly what they entered.
- **Account deleted in another window**: a user who tries to save it is told that it no longer exists, and the accounts are
  updated. If it is no longer listed when its card is pressed, the Accounts page opens as it does from the navigation bar.
- **Name is invalid but the balance is valid, or the other way round**: nothing is saved, and each field that has to be
  fixed has a message.
- **Save pressed repeatedly**: only one balance adjustment is recorded.
- **App closes or power is lost while saving**: afterwards the name, type, and balance are all changed, or none is.
- **Very large balance or very long account name**: a balance adjustment wraps or shortens them as an entry does.

## Requirements *(mandatory)*

### Functional Requirements

**Editing a balance**

- **FR-001**: The form for editing an account MUST have a required balance field next to the name and type. It MUST start
  with the account's saved balance.
- **FR-002**: The system MUST NOT accept a changed balance that is negative, and MUST say so beside the field. ₱0.00 MUST
  be accepted.
- **FR-003**: Apart from allowing ₱0.00, the balance MUST follow the same rules as the amount of an entry (001 FR-003): at
  most ₱999,999,999.99 and no more than two decimal places. Every invalid field of the form MUST be reported at the
  same time, and the entered values MUST be kept.
- **FR-004**: A balance counts as changed only when its amount differs from the one that the form opened with. An unchanged
  balance MUST always be accepted, even if it is negative or above the limit. It MUST NOT be recorded as a balance
  adjustment or change the saved balance.
- **FR-005**: After a changed balance is saved, the account MUST have exactly the entered balance, whatever its saved
  balance was at that moment. No other account may change.
- **FR-006**: The name, type, and balance MUST be saved together, either fully or not at all, also when the app stops
  during it.
- **FR-007**: The form MUST say that a changed balance is recorded as a balance adjustment and not as income or an
  expense.
- **FR-008**: The confirmation after saving MUST name the account and, when its balance is no longer
  the one that the form opened with, show the new balance in the normal text color.
- **FR-009**: The form for a new account MUST NOT have a balance field. New accounts still start at ₱0.00 (003 FR-003).

**Total Balance**

- **FR-010**: Users MUST NOT be able to edit the Total Balance anywhere, or press it. It MUST always equal the sum of the
  balances of all accounts, including after a balance adjustment is recorded or deleted.

**Home page**

- **FR-011**: Pressing an account's card on the home page MUST open the Accounts page and MUST NOT open a form. The whole
  card MUST react, and it MUST show when it is pointed at or has keyboard focus.
- **FR-012**: The cards MUST be reachable and usable with the keyboard alone. Screen readers MUST get the account's name,
  type, and balance, and that pressing the card goes to the account on the Accounts page.
- **FR-013**: When the Accounts page is opened from a card, keyboard focus MUST be on that account in the list, and the
  account MUST be scrolled into view. The focus MUST be visible, also when the card was pressed with the mouse, and screen
  readers MUST announce the account. The next Tab stop MUST be the account's "Edit" button.
- **FR-014**: The cards MUST keep the content, order, number, and arrangement of 003 FR-018 and FR-019.

**Balance adjustments**

- **FR-015**: Every change of a balance through the form MUST be recorded as one balance adjustment, with its account, the
  difference between the new and the saved balance, and the date and time of saving.
- **FR-016**: Balance adjustments MUST be listed together with entries and transfers on the Income/Expense page and under
  "Recently added", in the same order and counted in the same limits. Each MUST show that it is a balance adjustment, its
  account, its difference with a plus or minus sign, and its date and time. *(Extended by
  [006 FR-021](../006-track-loans/spec.md): the lists also have borrowing, lending, and payments of loans.)*
- **FR-017**: A balance adjustment MUST NOT count as income or an expense. It MUST be distinguishable from entries and
  transfers by more than color alone, and MUST NOT use the colors of income and expenses.
- **FR-018**: On the Income/Expense page, users MUST be able to delete a balance adjustment, after a confirmation that shows
  its account, difference, and date and time. The balance of the account MUST then change back by that difference. Users
  MUST NOT be able to edit a balance adjustment.
- **FR-019**: An account with balance adjustments is in use, so it MUST NOT be deleted (003 FR-005). The message MUST count
  them separately from entries and transfers, and say that they have to be deleted first. *(Extended by
  [006 FR-022](../006-track-loans/spec.md): loans and their payments use an account too.)*
- **FR-020**: A balance MUST be calculated as in 003 FR-006, plus the balance adjustments of the account. The limits for
  expenses and transfers (003 FR-041) MUST use the balance that results. *(Extended by
  [006 FR-018](../006-track-loans/spec.md): borrowing, lending, and payments of loans are part of it too.)*

**General**

- **FR-021**: Every balance and list, on every page, MUST be up to date after a balance is changed or a balance adjustment
  is deleted, without the user refreshing it. Nothing may change when that is rejected, cancelled, or fails.
- **FR-022**: If saving or deleting fails, or the account or balance adjustment no longer exists, the system MUST say so, as
  for accounts and transfers in 003 FR-039 and FR-040.
- **FR-023**: All accounts, entries, and transfers that exist when this feature is introduced MUST stay unchanged, with the
  same balances. This MUST need no action by the user.
- **FR-024**: Everything in this feature MUST be fully usable at every window width from 360 pixels and window height from
  480 pixels up, without horizontal scrolling, clipping, or unintended overlap. It MUST meet WCAG 2.1 level AA, follow the
  project's design rules, and work on Windows, macOS, and Linux.

### Changes to Earlier Features

All other rules of the earlier features still apply.

| Earlier rule | Now |
|---|---|
| 003 FR-004: users can change the name and type of an account | They can also change its balance |
| 003 FR-005: an account is in use when an entry or transfer uses it | Also when a balance adjustment does (FR-019) |
| 003 FR-006: users cannot set a balance directly | They can, in the edit form. The balance is still calculated, now including balance adjustments (FR-020). |
| 003 FR-021: the home page has no action on accounts | Pressing a card opens the Accounts page with focus on its account (FR-011, FR-013). As with "See more", this only changes the page. |
| 003 FR-026 and FR-028: the lists show entries and transfers | They also show balance adjustments (FR-016) |
| 003 FR-032: the confirmation names the account | It also shows a changed balance (FR-008) |

### Key Entities

- **Account**: As in 003. Its balance is calculated from its income, expenses, transfers, and balance adjustments.
- **Balance adjustment**: One direct change of an account's balance. Belongs to exactly one account and has a difference,
  which is never zero, and the date and time it was made.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 90% of users who have not used the feature before can correct the balance of an account without help,
  in under 30 seconds from the home page to the confirmation, measured with at least 10 people who are told only what to
  achieve.
- **SC-002**: From the home page, users get to any of their first 4 accounts on the Accounts page with one press, and then open
  its edit form with one more press of the mouse, or with Tab and Enter.
- **SC-003**: In 100% of checks, a saved balance is exactly the one entered, and the Total Balance is exactly the sum of all
  accounts. There is a check after each of at least 1,000 random changes that mix balance changes with adding, editing,
  and deleting entries and transfers and with deleting balance adjustments, and after a restart.
- **SC-004**: 100% of attempts to save a changed balance below zero are refused and change nothing.
- **SC-005**: 100% of balance changes can be found in the list, and deleting one restores the exact earlier balance when
  nothing else has changed.
- **SC-006**: With 10,000 entries, 1,000 transfers, and 20 accounts, a changed balance is shown everywhere within 1 second.

## Assumptions

- Only the edit form can change a balance. Changing it directly in a card or row, without a form, is out of scope.
- The form is the existing form for editing an account, in the middle of the window over the Accounts page.
- Money that a new account already holds is still logged as income, as decided in 003. Users who prefer not to can add the
  account first and then edit its balance.
- A balance adjustment always has the time of saving. Choosing another date, or adding a note or reason, is out of scope.
- A wrong balance adjustment is corrected by changing the balance again or by deleting the adjustment, so it does not
  need to be editable.
- Accounts can still become negative by deleting or changing income, as in 003. Only entering a negative balance is refused.
- Reports do not exist yet. When they do, they are expected to leave balance adjustments out of income and expenses.
