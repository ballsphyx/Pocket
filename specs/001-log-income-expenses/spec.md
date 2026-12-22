# Feature Specification: Log Income and Expenses

**Feature Branch**: `001-log-income-expenses`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "Let the user log their income and expenses. When logging an income/expense, the form should have the fields: categories, an optional note, optional date&time field otherwise will take the current date and time and amount."

**Refinement (2026-12-23)**: "user shouldn't be able to log a date&time that's in the future. Income and Expense must reflect in the Total Balance"

## Clarifications

### Session 2026-12-23

- Q: How should users be able to correct an entry they logged by mistake? → A: Edit and delete, with every field editable under the same rules as the form.
- Q: Should users be able to create their own categories? → A: No, fixed list only; custom categories come later.
- Q: Which devices must this feature work on? → A: Desktop only (Windows, macOS, Linux), with windows down to 360 pixels wide.
- Q: How should currency appear next to amounts? → A: One fixed currency for everyone: Philippine peso (PHP, ₱).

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
   expense is saved and the balance becomes -₱30.00, clearly shown as negative.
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
   unchanged.
5. **Given** a saved entry, **When** the user chooses to delete it and confirms, **Then** it
   disappears from the list and no longer counts toward the Total Balance.
6. **Given** the delete confirmation is shown, **When** the user cancels, **Then** the entry is kept.

### Edge Cases

- **Zero, negative, or non-numeric amount**: rejected with a message. The entry type, not a minus
  sign, determines whether money came in or went out.
- **More than two decimal places**: rejected with a message, never silently rounded.
- **Amount above the maximum or note over the length limit**: rejected with a message stating the
  limit.
- **Only a date or only a time is given**: rejected with a message asking for both or neither.
- **Date and time in the future**: rejected with a message, including a later time today. The current
  minute is accepted.
- **Expenses exceed income**: the expense is still accepted, and the Total Balance is negative.
- **Note containing only spaces**: treated as no note.
- **Form left open before saving with no date and time**: the time of saving is used, not the time
  the form was opened.
- **Save pressed repeatedly**: only one entry is created per submission.
- **Entry cannot be stored**: the user is told that it was not saved, and the form keeps its values.
- **Entry type changed while editing**: the category is cleared and must be picked again, and the
  Total Balance reflects the new type after saving.
- **Edit or delete cannot be stored**: the user is told, and the saved entry and Total Balance stay
  unchanged.
- **No entries yet, or the last one is deleted**: the list shows a message inviting the user to log their first entry.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to log an entry as either income or an expense.
- **FR-002**: The form MUST contain an amount (required), a category (required), a note (optional),
  and a date and time (optional), and MUST show which fields are required.
- **FR-003**: The amount MUST be greater than zero, at most 999,999,999.99, and have no more than two
  decimal places. It MUST be stored and shown exactly as entered in value.
- **FR-004**: Users MUST pick exactly one category from a fixed list that matches the entry
  type:
  - Expense: Food, Transport, Housing, Utilities, Health, Shopping, Entertainment, Education, Other
  - Income: Salary, Business, Investments, Gifts, Other
- **FR-005**: When the user switches the entry type, the system MUST clear the selected category and
  keep all other entered values.
- **FR-006**: The note MUST accept up to 500 characters.
- **FR-007**: When no date and time is given, the system MUST record the current local date and time
  at the moment of saving.
- **FR-008**: When a date and time is given, the system MUST record that value, provided it is not
  later than the current local date and minute at the moment of saving. Later values MUST be
  rejected.
- **FR-009**: The system MUST NOT save an invalid entry. It MUST identify each invalid field, explain
  how to fix it, and keep the entered values.
- **FR-010**: After a successful save, the system MUST confirm it and reset the form for a new entry.
- **FR-011**: If saving fails, the system MUST tell the user and keep the entered values.
- **FR-012**: Saved entries MUST remain available after the app is closed and reopened.
- **FR-013**: Users MUST be able to view saved entries, newest first, each showing its type, amount,
  category, date and time, and note if present.
- **FR-014**: Income and expenses MUST be distinguishable by more than color alone.
- **FR-015**: The form, list, and Total Balance MUST be fully usable at every window width
  from 360 pixels up, without horizontal scrolling or clipped content.
- **FR-016**: The system MUST show a Total Balance equal to the sum of all saved income minus the sum
  of all saved expenses, exact to two decimal places.
- **FR-017**: The Total Balance MUST update after each successful save, edit, or deletion without any
  further user action, and MUST NOT change when one is rejected, cancelled, or fails.
- **FR-018**: A negative Total Balance MUST be allowed and MUST be distinguishable by more than color
  alone.
- **FR-019**: Users MUST be able to edit the type, amount, category, note, and date and time of any
  saved entry, under the same rules as a new entry. Cancelling MUST leave the entry unchanged.
- **FR-020**: Users MUST be able to delete any saved entry. The system MUST ask for confirmation
  first, and deletion is permanent.
- **FR-021**: If an edit or deletion fails, the system MUST tell the user and leave the saved entry
  unchanged.
- **FR-022**: Every capability in this feature MUST work on Windows, macOS, and Linux desktops.
- **FR-023**: Every displayed amount and the Total Balance MUST show the ₱ symbol, thousands
  separators, and two decimal places, such as ₱1,987.50, with negatives shown as -₱30.00. The amount
  field MUST show ₱ beside it, and users MUST NOT need to type it.

### Key Entities

- **Entry**: One record of money received or spent. Has a type (income or expense), an amount in
  Philippine pesos, one category, an optional note, and the date and time it occurred.
- **Category**: A named label for grouping entries. Each belongs to one entry type; "Other" exists
  for both.
- **Total Balance**: All saved income minus all saved expenses. It is always derived from the entries
  and is never entered by the user.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can log an entry with only the required fields in under 15 seconds.
- **SC-002**: At least 90% of first-time users log an entry successfully on their first attempt
  without help.
- **SC-003**: 100% of entries confirmed as saved are present and unchanged after the app is
  restarted.
- **SC-004**: A saved, edited, or deleted entry is reflected in the list and Total Balance within 1
  second.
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
  out of scope; users can log existing money as income.
- Restoring deleted entries and keeping a history of edits are out of scope.
- Dates and times use the device's local time. Changing time zones later does not alter the recorded
  date and time.
- Phones and tablets are out of scope for this feature.
