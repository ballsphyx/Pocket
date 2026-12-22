# Feature Specification: Home Page

**Feature Branch**: `002-home-page`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "I want a home page. The home page must show total balance, 10 of the most recent transactions. A navigation bar on the left that can be collapsed and hidden with a button. For now, only add the button for Income/Expense in the navigation bar."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See My Money at a Glance (Priority: P1)

A user opens Pocket and lands on the home page. Without doing anything else, they see their Total
Balance and their 10 most recent transactions.

**Why this priority**: This is the purpose of the home page. It answers "how much do I have, and what
happened lately?" as soon as the app opens.

**Independent Test**: With 12 saved entries, open the app and confirm that the home page shows the
correct Total Balance and only the 10 newest entries, newest first.

**Acceptance Scenarios**:

1. **Given** 12 saved entries, **When** the user opens the app, **Then** the home page appears with the
   Total Balance of all 12 entries and a list of the 10 newest, newest first.
2. **Given** 3 saved entries, **When** the user opens the home page, **Then** all 3 are listed.
3. **Given** no saved entries, **When** the user opens the home page, **Then** the Total Balance is
   ₱0.00 and a message invites them to log their first entry on the Income/Expense page.
4. **Given** income of ₱2,000.00 in "Salary" and an expense of ₱12.50 in "Food" with the note "Lunch
   with Sam", **When** the user views the home page, **Then** each shows its type, amount, category,
   and date and time, the expense also shows its note, and the Total Balance is ₱1,987.50.
5. **Given** expenses exceed income by ₱30.00, **When** the user views the home page, **Then** the
   Total Balance is -₱30.00, clearly shown as negative.

---

### User Story 2 - Go to Income/Expense and Back (Priority: P2)

A user who wants to log or correct an entry chooses "Income/Expense" in the navigation bar on the
left. When finished, they choose the Pocket name at the top of the app to return to the home page,
which already includes their changes.

**Why this priority**: Logging, editing, and deleting entries move off the opening page, so users need
a clear way to reach them.

**Independent Test**: From the home page, choose "Income/Expense", log an expense, return to the home
page, and confirm that the expense is listed and the Total Balance is lower by its amount.

**Acceptance Scenarios**:

1. **Given** the home page is open, **When** the user chooses "Income/Expense" in the navigation bar,
   **Then** the page for logging, viewing, editing, and deleting entries opens, and the button is
   marked as the current page.
2. **Given** the Income/Expense page is open, **When** the user chooses the Pocket name, **Then** the
   home page opens and "Income/Expense" is no longer marked as current.
3. **Given** a Total Balance of ₱100.00, **When** the user logs an expense of ₱12.50 dated now and
   returns to the home page, **Then** that expense is first in the list and the Total Balance is
   ₱87.50.
4. **Given** 11 saved entries, **When** the user deletes the newest and returns to the home page,
   **Then** it is gone and the entry that was 11th is now listed 10th.
5. **Given** a half-filled new entry, **When** the user goes to the home page and comes back, **Then**
   everything they typed is still there.
6. **Given** the navigation bar is shown, **When** the user looks at its page buttons, **Then**
   "Income/Expense" is the only one.

---

### User Story 3 - Hide and Show the Navigation Bar (Priority: P3)

A user who wants more room presses a button to hide the navigation bar. The page uses the freed space.
Pressing the same button brings the bar back.

**Why this priority**: It makes the app more comfortable, especially in small windows, but users can
reach everything without it on a wide window.

**Independent Test**: Press the button and confirm that the bar disappears completely and the page
widens. Press it again and confirm that the bar returns.

**Acceptance Scenarios**:

1. **Given** the navigation bar is shown beside the page, **When** the user presses the hide button,
   **Then** the bar disappears completely, the page uses its space, and the button stays visible.
2. **Given** the navigation bar is hidden, **When** the user presses the button, **Then** the bar
   returns on the left.
3. **Given** the user has hidden the navigation bar in a wide window, **When** they move to another
   page, **Then** the bar stays hidden.
4. **Given** a window less than 768 pixels wide, **When** the user opens the app, **Then** the bar is
   hidden and the page uses the full width.
5. **Given** a window less than 768 pixels wide with the bar opened over the page, **When** the user
   chooses "Income/Expense", presses Escape, or presses outside the bar, **Then** the bar closes. Only
   choosing "Income/Expense" changes the page.

### Edge Cases

- **More than 10 entries**: only the newest 10 are listed. The Total Balance still counts every entry,
  and the full list stays on the Income/Expense page.
- **Several entries with the same date and time**: the most recently added comes first, including when
  deciding which entries are in the 10.
- **New entry dated in the past**: it appears on the home page only if its date and time is among the
  10 newest. The Total Balance changes either way.
- **Saved data cannot be loaded**: the home page shows an error and "Try again" instead of the Total
  Balance and list, never ₱0.00 or an empty list. The navigation bar still works.
- **Entries are still loading**: the home page says so, and shows no balance or empty-list message.
- **User leaves the Income/Expense page while an entry is being saved**: the save continues, and its
  confirmation or error is shown on whichever page is open. If it fails, the typed values are kept.
- **Confirmation showing when the user changes page**: it stays for its full time.
- **Edit or delete dialog open**: the navigation bar, its button, and the Pocket name cannot be used
  until the dialog is closed, so changes are not lost by accident.
- **User chooses the page they are already on**: the page and anything typed stay as they are.
- **Window resized across 768 pixels**: below it, the bar becomes hidden. At or above it, the bar
  returns to how the user last left it in a wide window. The page and anything typed are kept.
- **Very long note or very large balance**: wraps within the page, with nothing cut off.
- **Window too short to show the whole page**: the page scrolls, while the navigation bar and its
  button stay in reach.

## Requirements *(mandatory)*

### Functional Requirements

**Home page**

- **FR-001**: The app MUST open on the home page every time it starts.
- **FR-002**: The home page MUST show the Total Balance of all saved entries, calculated and displayed
  as on the Income/Expense page.
- **FR-003**: The home page MUST list the 10 most recent entries, or all of them when there are fewer
  than 10. "Most recent" means the latest recorded date and time, and entries with the same date and
  time MUST be ordered with the most recently added first.
- **FR-004**: Each listed entry MUST show its type, amount, category, date and time, and note if
  present, in the same form as on the Income/Expense page. Income and expenses MUST be distinguishable
  by more than color alone.
- **FR-005**: The home page MUST only display entries. Logging, editing, and deleting MUST remain on the
  Income/Expense page.
- **FR-006**: When there are no entries, the home page MUST show a Total Balance of ₱0.00 and a message
  that invites the user to log their first entry on the Income/Expense page.
- **FR-007**: The home page MUST reflect every entry saved, edited, or deleted before it is shown,
  without the user refreshing it.
- **FR-008**: While entries are loading, the home page MUST say so. If loading fails, it MUST show an
  error and a way to try again, and MUST NOT show a zero balance or an empty list.

**Navigation**

- **FR-009**: The app MUST have a navigation bar on the left side of every page.
- **FR-010**: The navigation bar MUST contain exactly one page button, labeled "Income/Expense", which
  opens the page for logging, viewing, editing, and deleting entries.
- **FR-011**: The Pocket name MUST be visible at the top of every page, whether the navigation bar is
  shown or hidden, and choosing it MUST open the home page.
- **FR-012**: When the Income/Expense page is open, its button MUST be marked as current by more than
  color alone.
- **FR-013**: Everything users could do before this feature MUST still be possible on the Income/Expense
  page, with the same rules and results.
- **FR-014**: Moving between pages MUST keep the values of an unsaved new entry for as long as the app is
  open.
- **FR-015**: Results of saving, editing, or deleting MUST be shown even if the user has changed page.

**Hiding and showing the navigation bar**

- **FR-016**: A button that is visible on every page MUST hide the navigation bar when it is shown, and
  show it when it is hidden. The button MUST stay in the same place in both cases.
- **FR-017**: When hidden, the navigation bar MUST be completely removed from view and from keyboard and
  screen reader navigation.
- **FR-018**: In windows at least 768 pixels wide, the bar MUST be shown when the app starts, and MUST sit
  beside the page without covering it. Hiding it MUST give its space to the page. The user's choice
  MUST last until the app is closed.
- **FR-019**: In windows less than 768 pixels wide, the bar MUST start hidden and MUST open over the page.
  It MUST close when the user chooses a page, presses Escape, presses outside it, or presses its
  button.

**Usability**

- **FR-020**: Both pages and the navigation bar MUST be fully usable at every window width from 360
  pixels up: all content readable and every control reachable, with no horizontal scrolling, clipping,
  or unintended overlap.
- **FR-021**: Every action MUST be possible with the keyboard alone, with visible focus. After a page
  change, focus MUST move to the new page. When the bar closes without a page change, focus MUST be on
  its button if it was inside the bar.
- **FR-022**: Screen readers MUST be able to identify the navigation bar, the current page, and whether
  the bar is shown or hidden.
- **FR-023**: The feature MUST meet WCAG 2.1 level AA and follow the project's design rules.
- **FR-024**: The feature MUST work on Windows, macOS, and Linux desktops.

### Key Entities

No new information is stored. The home page uses what already exists:

- **Entry**: One record of money received or spent, called a "transaction" in the request. Has a type,
  amount, category, optional note, and date and time.
- **Total Balance**: All saved income minus all saved expenses.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users see their Total Balance and most recent entries on opening the app, with no clicks or
  key presses.
- **SC-002**: With 10,000 saved entries, the home page shows its balance and list within 1 second of
  being opened from another page.
- **SC-003**: The Total Balance and entries on the home page match the saved entries exactly in 100% of
  checks, including after logging, editing, deleting, and restarting.
- **SC-004**: Users can reach the Income/Expense page from the home page in one action when the
  navigation bar is shown, and in two when it is hidden.
- **SC-005**: At least 90% of first-time users can open the Income/Expense page, return to the home page,
  and hide and show the navigation bar without help, measured with at least 10 people who have not
  used the app.
- **SC-006**: Every action available before this feature can still be completed.

## Assumptions

- This feature builds on [Log Income and Expenses](../001-log-income-expenses/spec.md), and its rules for
  entries, amounts, dates, and the Total Balance still apply.
- "Income/Expense" opens the app's existing screen, which keeps its form, full list, and Total Balance.
- The request allows only the Income/Expense button in the navigation bar, so the Pocket name at the top
  of the app is the way back to the home page. A Home button can be added later.
- "Collapsed and hidden" means that the bar disappears completely, rather than shrinking to a strip of
  icons.
- The home page is for viewing only, because the request asks it to show information. Editing or
  deleting from it is out of scope.
- Whether the bar is hidden is not remembered after the app is closed.
- Other pages, charts, budgets, searching, and filtering are out of scope.
