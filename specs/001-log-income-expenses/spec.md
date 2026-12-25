# Feature Specification: Log Income and Expenses

**Feature Branch**: `001-log-income-expenses`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "Let the user log their income and expenses. When logging an income/expense, the form should have the fields: categories, an optional note, optional date&time field otherwise will take the current date and time and amount."

**Refinement (2026-12-23)**: "user shouldn't be able to log a date&time that's in the future. Income and Expense must reflect in the Total Balance"

**Refinement (2026-12-23, v2)**: "Instead of having the form side by side the list. Remove the total balance card first. Add a Log button that will show a modal on the center of the screen where the form will live. The list can then fill up the rest of the income/expense page". Until a later feature shows the Total Balance again, the rules for showing it below do not apply to this page. How it is calculated does not change.

## Clarifications

### Session 2026-12-23

- Q: How should users be able to correct an entry they logged by mistake? → A: Edit and delete, with every field editable under the same rules as the form.
- Q: Should users be able to create their own categories? → A: No, fixed list only; custom categories come later.
- Q: Which devices must this feature work on? → A: Desktop only (Windows, macOS, Linux), with windows down to 360 pixels wide.
- Q: How should currency appear next to amounts? → A: One fixed currency for everyone: Philippine peso (PHP, ₱).
- Q: How should amounts be typed? → A: Commas are added automatically while typing, and users never type the peso symbol.
- Q: What happens when the date and time is cleared while editing? → A: The entry keeps its original date and time.
- Q: When are users warned about unsaved changes? → A: Only when closing a new entry or an edit that has changes.
- Q: How do users enter money they already have? → A: Log it as income; there is no opening balance setting.
- Q: What happens when saved data is damaged or cannot be opened? → A: Show an error with a way to try again; never replace or erase the data.
- Q: Are backing up and moving data included? → A: No, both are out of scope.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Log an Expense (Priority: P1)

A user who has just spent money opens the form, chooses "Expense", enters the amount, picks a
category, and saves. They can add a note. The entry appears in their list of entries, so they know it
was recorded.

**Why this priority**: Expenses are the most frequent thing a user records. This story alone is a
usable expense log.

**Independent Test**: Save an expense with only an amount and a category, restart the app, and
confirm that the entry is still listed with the correct details.

**Acceptance Scenarios**:

1. **Given** the form is open with "Expense" selected, **When** the user enters 12.50, picks "Food",
   and saves, **Then** an expense of ₱12.50 in "Food" appears in the list with the date and time of
   saving.
2. **Given** the form is open, **When** the user also enters the note "Lunch with Sam" and saves,
   **Then** the entry appears with that note.
3. **Given** the amount or category is missing, **When** the user tries to save, **Then** nothing is
   saved, a message identifies each field to fix, and the values already entered are kept.
4. **Given** an expense has been saved, **When** the user closes and reopens the app, **Then** the
   entry is still listed, unchanged.
5. **Given** the form is open, **When** the user types 2000.5 in the amount field, **Then** the field
   shows 2,000.5 beside a ₱ symbol they did not type, and saving records ₱2,000.50.
6. **Given** the app is running on Windows, macOS, or Linux, **When** any scenario in this
   specification is carried out, **Then** the outcome is the same on each.

---

### User Story 2 - Log Income (Priority: P2)

A user who has received money opens the same form, chooses "Income", enters the amount, picks an
income category, and saves.

**Why this priority**: Income completes the picture of the user's money, but is usually recorded
less often than expenses.

**Independent Test**: Save an income entry and confirm that it is listed as income, clearly
distinguishable from an expense.

**Acceptance Scenarios**:

1. **Given** the form is open with "Income" selected, **When** the user enters 2000, picks "Salary",
   and saves, **Then** an income entry of ₱2,000.00 in "Salary" appears in the list, marked as income.
2. **Given** the user has picked an expense category, **When** they switch to "Income", **Then** the
   income categories are offered, the previous category is cleared, and the amount, note, and date
   and time are kept.

---

### User Story 3 - See the Total Balance (Priority: P3)

A user sees their Total Balance, which goes up when they log income and down when they log an
expense.

**Why this priority**: The balance turns individual entries into an answer to "how much do I have?",
but it depends on entries being logged first.

**Independent Test**: Starting with no entries, log income of ₱2,000.00 and an expense of ₱12.50, and
confirm that the Total Balance shows ₱1,987.50, including after a restart.

**Acceptance Scenarios**:

1. **Given** there are no entries, **When** the user opens the app, **Then** the Total Balance is
   ₱0.00.
2. **Given** a Total Balance of ₱100.00, **When** the user logs income of ₱50.00, **Then** it becomes
   ₱150.00.
3. **Given** a Total Balance of ₱100.00, **When** the user logs an expense of ₱130.00, **Then** the
   expense is saved and the balance becomes -₱30.00, clearly shown as negative. *(Changed by
   [003 FR-041](../003-manage-accounts/spec.md): it is now refused.)*
4. **Given** an entry is rejected or cannot be stored, **When** the user views the Total Balance,
   **Then** it is unchanged.

---

### User Story 4 - Log an Entry for a Past Date and Time (Priority: P4)

A user who forgot to record something sets the date and time it happened before saving.

**Why this priority**: It keeps records accurate when entries are logged late, but logging still
works without it.

**Independent Test**: Save an entry dated yesterday at 18:30 and confirm that the list shows that
date and time, not the time of saving.

**Acceptance Scenarios**:

1. **Given** the form is open, **When** the user sets yesterday at 18:30 and saves, **Then** the
   entry is recorded with yesterday's date and 18:30.
2. **Given** the user set a date and time, **When** they clear it and save, **Then** the entry is
   recorded with the date and time of saving.
3. **Given** entries with different dates, **When** the user views the list, **Then** entries are
   ordered from newest to oldest by their recorded date and time.
4. **Given** the form is open, **When** the user sets a date and time in the future and tries to
   save, **Then** nothing is saved, a message says the date and time cannot be in the future, and
   the entered values are kept.

---

### User Story 5 - Correct or Delete an Entry (Priority: P5)

A user who notices a mistake opens the entry from the list and either changes any of its fields or
deletes it. The list and Total Balance reflect the correction.

**Why this priority**: Mistakes make the Total Balance wrong, so users need a way to fix them, but
entries have to exist first.

**Independent Test**: Log an expense of ₱125.00, edit it to ₱12.50, and confirm that the list and Total
Balance are corrected. Delete it and confirm that both no longer include it, including after a
restart.

**Acceptance Scenarios**:

1. **Given** a saved entry, **When** the user opens it for editing, **Then** the form shows its
   current type, amount, category, note, and date and time.
2. **Given** a Total Balance of ₱100.00 that includes an expense of ₱125.00, **When** the user changes
   that expense to 12.50 and saves, **Then** the entry shows ₱12.50 and the balance becomes ₱212.50.
3. **Given** an entry is being edited, **When** the user enters an invalid value and tries to save,
   **Then** the same messages as for a new entry are shown and the saved entry is unchanged.
4. **Given** an entry is being edited, **When** the user cancels, **Then** the saved entry is
   unchanged. If they had changed anything, they are first asked whether to discard the changes.
5. **Given** a saved entry, **When** the user chooses to delete it and confirms, **Then** it
   disappears from the list and no longer counts toward the Total Balance.
6. **Given** the delete confirmation is shown, **When** the user cancels, **Then** the entry is kept.
7. **Given** an entry dated yesterday at 18:30 is being edited, **When** the user clears the date and
   time and saves, **Then** the entry keeps yesterday's date and 18:30.
8. **Given** an edit has been saved, **When** the edit form closes, **Then** a confirmation appears
   and focus returns to the entry in the list.

### Edge Cases

- **Zero, negative, or non-numeric amount**: rejected with a message. The entry type, not a minus
  sign, determines whether money came in or went out.
- **More than two decimal places**: rejected with a message, never silently rounded.
- **Amount above the maximum or note over the length limit**: rejected with a message stating the
  limit.
- **Commas or a ₱ symbol typed by the user**: ignored, because the app supplies both.
- **Letters, a minus sign, or extra decimals typed by the user**: stay visible in the field without
  added commas, and are rejected with a message on saving.
- **Pasted amount**: surrounding spaces, a leading ₱, and correctly placed commas are accepted. Other
  text, including misplaced commas such as 20,00, leaves the field unchanged and shows a message.
- **Only a date or only a time is given**: rejected with a message asking for both or neither.
- **Date and time in the future**: rejected with a message, including a later time today. The current
  minute is accepted.
- **Date before January 1, 1900**: rejected with a message, to catch typing mistakes.
- **Clock or time zone change makes a saved entry appear to be in the future**: the entry stays
  listed and counted, and can be edited as long as its date and time is not changed to another future
  value.
- **Expenses exceed income**: the expense is still accepted, and the Total Balance is negative. *(Changed by
  [003 FR-041](../003-manage-accounts/spec.md): an expense cannot be more than its account has.)*
- **Note containing only spaces**: treated as no note.
- **New entry left open before saving with no date and time**: the time of saving is used, not the time
  the form was opened.
- **Save pressed repeatedly**: only one entry is created per submission.
- **Entry cannot be stored**: the user is told that it was not saved, and the form keeps its values.
- **Entry type changed while editing**: the category is cleared and must be picked again, and the
  Total Balance reflects the new type after saving.
- **Edit or delete cannot be stored**: the user is told, and the saved entry and Total Balance stay
  unchanged.
- **Saved, but the list or Total Balance cannot be refreshed**: the user is told that the entry was
  saved and is offered "Try again", so that they do not log it twice.
- **Saved data is damaged or cannot be opened**: an error and "Try again" are shown instead of the
  list and Total Balance. The data is never replaced or erased.
- **App closes or power is lost during a save, edit, or deletion**: afterwards the action is either
  fully applied or not applied at all.
- **New entry closed after something was entered**: the user is first asked whether to discard it.
- **App closed with a half-filled new entry**: its values are lost without a warning.
- **No entries yet, or the last one is deleted**: the list shows a message inviting the user to log their first entry.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to log an entry as either income or an expense. A new form MUST start
  on "Expense".
- **FR-002**: The form MUST contain an amount (required), a category (required), a note (optional),
  and a date and time (optional), and MUST show which fields are required.
- **FR-003**: The amount MUST be greater than zero, at most 999,999,999.99, and have no more than two
  decimal places. It MUST be stored and shown exactly as entered in value. Thousands
  separators MUST fill in dynamically while users are typing (see FR-024). Separators and surrounding
  spaces do not affect the value.
- **FR-004**: Users MUST pick exactly one category from a fixed list that matches the entry
  type:
  - Expense: Food, Transport, Housing, Utilities, Health, Shopping, Entertainment, Education, Other
  - Income: Salary, Business, Investments, Gifts, Other
- **FR-005**: When the user switches the entry type, the system MUST clear the selected category and
  keep all other entered values.
- **FR-006**: The note MUST accept up to 500 characters, counted after removing surrounding spaces and line
  breaks. Every character counts as one, including a line break inside the note. An emoji made of
  several parts can count as more than one.
- **FR-007**: When a new entry has no date and time, the system MUST record the current local date and time
  at the moment of saving. When both are cleared during an edit, the entry MUST keep its original date
  and time.
- **FR-008**: When a date and time is given, the system MUST record that value, provided it is not
  earlier than January 1, 1900 and not later than the current local date and minute at the moment of
  saving. Other values MUST be rejected, except that an edit MUST accept the entry's own unchanged
  date and time.
- **FR-009**: The system MUST NOT save an invalid entry. It MUST identify each invalid field, explain
  how to fix it, and keep the entered values.
- **FR-010**: After a new entry or an edit is saved, the system MUST close the form and show a
  confirmation message. The form for a new entry MUST always open with "Expense" selected and every
  other field empty. After a deletion, the system MUST also show a confirmation message. Each message
  MUST be a pop-up at the top of the window that says what happened and shows the entry's type and
  amount, in green for income and red for an expense. It MUST disappear on its own after 5 seconds, or
  when the next message replaces it, and clicking MUST NOT close it. *(Extended by
  [006 FR-042](../006-track-loans/spec.md): a message about a loan has a button that opens it.)*
- **FR-011**: If saving fails, the system MUST tell the user and keep the entered values.
- **FR-012**: Saved entries MUST remain available after the app is closed and reopened. If the app stops
  during a save, edit, or deletion, that action MUST be either fully applied or not applied. If saved
  data cannot be opened, the system MUST say so, offer to try again, and MUST NOT replace or erase it.
- **FR-013**: Users MUST be able to view saved entries, newest first, each showing its type, amount,
  category, date and time, and note if present. Entries with the same date and time MUST be ordered
  with the most recently added first. The list MUST show the newest 100 entries at first and let users
  show 100 more at a time. Dates and times MUST appear in 12-hour form, such as Dec 23, 2026, 6:30 PM.
- **FR-014**: Income and expenses MUST be distinguishable by more than color alone.
- **FR-015**: The form, list, Total Balance, edit form, and all confirmations MUST be fully usable at every
  window width from 360 pixels up: all content readable and every control reachable, with no
  horizontal scrolling, clipping, or overlap, except that a confirmation floats over the page without
  blocking it.
- **FR-016**: The system MUST show a Total Balance equal to the sum of all saved income minus the sum
  of all saved expenses, exact to two decimal places.
- **FR-017**: The Total Balance MUST update after each successful save, edit, or deletion without any
  further user action, and MUST NOT change when one is rejected, cancelled, or fails.
- **FR-018**: A negative Total Balance MUST be allowed and MUST be distinguishable by more than color
  alone.
- **FR-019**: Users MUST be able to edit the type, amount, category, note, and date and time of any
  saved entry, under the same rules as a new entry except where FR-007 and FR-008 differ. Cancelling
  MUST leave the entry unchanged, and MUST ask for confirmation first if anything was changed.
- **FR-020**: Users MUST be able to delete any saved entry. The system MUST first ask for confirmation,
  showing the entry's type, amount, category, and date and time. Deletion is permanent.
- **FR-021**: If an edit or deletion fails, the system MUST tell the user, leave the saved entry unchanged,
  and, for an edit, keep the entered values.
- **FR-022**: Every capability in this feature MUST work on Windows, macOS, and Linux desktops.
- **FR-023**: Every displayed amount and the Total Balance MUST show the ₱ symbol, thousands
  separators, and two decimal places, such as ₱1,987.50, with negatives shown as -₱30.00. The amount
  field MUST always show ₱ beside it, and users MUST NOT need to type it.
- **FR-024**: The amount field MUST add thousands separators automatically while the user types, so
  that typing 2000 shows 2,000. Adding them MUST NOT move the typing position away from the digits
  being edited, including when the user edits the middle of an amount or deletes digits.
- **FR-025**: While entries are loading, the system MUST show that they are loading. If loading fails,
  it MUST show an error and a way to try again, and MUST NOT show an empty list or a zero balance.
- **FR-026**: If an action succeeds but the list or Total Balance cannot be refreshed, the system MUST
  say that the action succeeded and offer to try the refresh again.
- **FR-027**: Every action MUST be possible with the keyboard alone, with visible focus. Opening a
  dialog MUST move focus into it, Escape MUST cancel it, and closing it MUST return focus to where it
  was, or to the list if that entry is gone. After a rejected save, focus MUST move to the first
  invalid field.
- **FR-028**: Errors and confirmations MUST be announced to screen readers, and every field MUST have
  a visible label.
- **FR-029**: The feature MUST meet WCAG 2.1 level AA, including text contrast of at least 4.5:1, or
  3:1 for large text.
- **FR-030**: The page MUST show the list of entries across all of its space, with a "Log" button above it
  that stays in reach while the list scrolls. The button MUST open the form for a new entry in the
  middle of the window, over the page. Closing the form MUST return focus to the button, and MUST ask
  for confirmation first if anything was entered.

### Key Entities

- **Entry**: One record of money received or spent. Has a type (income or expense), an amount in
  Philippine pesos, one category, an optional note, and the date and time it occurred.
- **Category**: A named label for grouping entries. Each belongs to one entry type; "Other" exists
  for both.
- **Total Balance**: All saved income minus all saved expenses. It is always derived from the entries
  and is never entered by the user.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users who have logged an entry before can log another with only the required fields in under
  15 seconds, from an open, empty form to the confirmation message.
- **SC-002**: At least 90% of first-time users log an entry successfully on their first attempt
  without help, measured with at least 10 people who have not used the app.
- **SC-003**: 100% of entries confirmed as saved are present and unchanged after the app is
  restarted.
- **SC-004**: With 10,000 saved entries, a saved, edited, or deleted entry is reflected in the list and
  Total Balance within 1 second.
- **SC-005**: Every invalid submission is blocked with a message for each field that needs fixing.
- **SC-006**: The Total Balance matches the saved entries exactly in 100% of checks, including after a
  restart.

## Assumptions

- The app has a single user on one device, so there are no accounts or sign-in, and logging works
  offline.
- All amounts are in Philippine pesos. Choosing or converting currencies is out of scope.
- "Categories" in the request means a list from which the user picks one category per entry. The
  list is fixed in this feature; creating, renaming, and deleting categories are out of scope and
  expected in a later feature.
- A basic list of entries is included so that users can confirm what they logged. Searching,
  filtering, budgets, reports, and totals other than the Total Balance are out of scope.
- The Total Balance starts at 0.00 and covers all entries of all dates. Setting an opening balance is
  out of scope. Users log existing money as income, accepting that it counts as income in any later
  reports.
- Restoring deleted entries and keeping a history of edits are out of scope.
- Dates and times use the device's local time. Changing time zones later does not alter the recorded
  date and time.
- Backing up, exporting, and moving entries to another device are out of scope. Entries exist only on
  the device where they were logged.
- Entries are stored unencrypted and protected by the user's device login. Amounts and notes are never
  written to logs.
- Phones and tablets are out of scope for this feature.
