# Feature Specification: Home Page

**Feature Branch**: `002-home-page`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "I want a home page. The home page must show total balance, 10 of the most recent transactions. A navigation bar on the left that can be collapsed and hidden with a button. For now, only add the button for Income/Expense in the navigation bar."

## Clarifications

### Session 2026-12-23

- Q: How should users get back to the home page from the Income/Expense page? → A: By choosing the Pocket name at the top of the app; the navigation bar has only "Income/Expense".
- Q: Should the app remember that the navigation bar was hidden after it is closed and reopened? → A: No, the bar is shown again each time the app starts in a wide window.
- Q: What should users be able to do with a transaction listed on the home page? → A: Only view it; editing and deleting stay on the Income/Expense page.
- Q: Should the 10 most recent transactions be chosen by the date on each transaction, or by when it was added to the app? → A: By when it was added; anything just logged comes first, whatever its date.
- Q: What should happen to the navigation bar when it is collapsed? → A: In a wide window, it shrinks to a strip of icons, each with a tooltip. In a narrow window, no bar is shown until the user opens it.
- Q: How do the collapse button and the Pocket name show what they do? → A: The button is an icon with a tooltip. The Pocket name has a soft highlight and a tooltip.
- Q: In what order are things shown on the home page? → A: The Total Balance first, with the largest text, then the list, at every window size.
- Q: Do pages show their name as a visible heading? → A: No, only the navigation bar shows the current page. The names are given to screen readers.
- Q: How does the navigation bar move? → A: With a short animation of about 0.2 seconds, or instantly for users who prefer less motion.
- Q: What is the home page's list called? → A: "Recently added".
- Q: Which choices close the bar in a narrow window? → A: Any choice of page, including the Pocket name and the page already open.
- Q: Where does keyboard focus go after changing page? → A: To the start of the page area, and screen readers say the page's name.
- Q: Do loading and failures look the same on both pages? → A: Yes, and trying again on one page fixes both.
- Q: Which word do users see for what they log? → A: "Entries".
- Q: How quickly must the home page appear after starting the app? → A: Within 2 seconds, with 10,000 entries.
- Q: How is the visual hierarchy checked? → A: With measurable checks (FR-023).

### Session 2026-12-24

- Q: Where is the bar's button in a narrow window, and how much does the open bar cover? → A: The button is in the upper right corner. The open bar covers the whole window. This replaces a button beside the Pocket name and a bar over part of the page.
- Q: What are people told before the user test? → A: Only the goals, not where the controls are.
- Q: Are older entries that were revealed still shown after leaving the Income/Expense page and returning? → A: Yes, with the list starting at the top.
- Q: What is the smallest supported window height? → A: 480 pixels.
- Q: How do long notes appear on the home page? → A: Shortened to 2 lines, ending with "…".
- Q: Are the details in the UI contract requirements? → A: Yes, all of them.
- Q: Where do notifications appear? → A: In the middle of the top of the window, clear of the navigation, so that the Pocket name and the bar's button stay visible.
- Q: Where are the Pocket name and the bar's button, and how large are the bar and the page? → A: Changed after trying the app, to match `Theme_Sample.jpeg`: both are part of the bar, which is as high as the window, and the page fills the rest of the window. This replaces the header above both, and the button may move when the bar collapses.
- Q: On which computer and build is the 2-second start measured? → A: An optimized build on the project owner's computer. Automatic tests only report their time.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See My Money at a Glance (Priority: P1)

A user opens Pocket and lands on the home page. Without doing anything else, they see their Total
Balance and the 10 entries they added most recently.

**Why this priority**: This is the purpose of the home page. It answers "how much do I have, and what
happened lately?" as soon as the app opens.

**Independent Test**: With 12 saved entries, open the app and confirm that the home page shows the
correct Total Balance and only the 10 most recently added entries, last added first.

**Acceptance Scenarios**:

1. **Given** 12 saved entries, **When** the user opens the app, **Then** the home page appears with the
   Total Balance of all 12 entries and a list of the 10 most recently added, last added first.
2. **Given** 3 saved entries, **When** the user opens the home page, **Then** all 3 are listed.
3. **Given** no saved entries, **When** the user opens the home page, **Then** the Total Balance is
   ₱0.00 and a message invites them to log their first entry on the Income/Expense page.
4. **Given** income of ₱2,000.00 in "Salary" and an expense of ₱12.50 in "Food" with the note "Lunch
   with Sam", **When** the user views the home page, **Then** each shows its type, amount, category,
   and date and time, the expense also shows its note, and the Total Balance is ₱1,987.50.
5. **Given** expenses exceed income by ₱30.00, **When** the user views the home page, **Then** the
   Total Balance is -₱30.00, clearly shown as negative.
6. **Given** 10 saved entries dated this week, **When** the user logs an expense dated last year and
   opens the home page, **Then** that expense is first in the list, showing last year's date, and the
   entry that was added first is no longer listed.
7. **Given** an entry with a note of 500 characters, **When** the user views the home page, **Then** the
   note takes up at most 2 lines and ends with "…". On the Income/Expense page, it is shown in full.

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
3. **Given** a Total Balance of ₱100.00, **When** the user logs an expense of ₱12.50 and returns to the
   home page, **Then** that expense is first in the list and the Total Balance is ₱87.50.
4. **Given** 11 saved entries, **When** the user deletes the last one added and returns to the home page,
   **Then** it is gone and the entry that was 11th is now listed 10th.
5. **Given** the form for a new entry is open, **When** the user tries to change page, **Then** they
   cannot until they save or close the form.
6. **Given** the navigation bar is shown, **When** the user looks at its page buttons, **Then**
   "Income/Expense" is the only one.
7. **Given** the home page is open in a wide window, **When** the user reaches "Income/Expense" with Tab
   and presses Enter, **Then** the page opens, focus moves to the start of the page area, and a screen
   reader says "Income/Expense".
8. **Given** the user has revealed 200 entries, **When** they go to the home page and come back, **Then**
   all 200 are still listed, and the list starts at the top.

---

### User Story 3 - Collapse and Expand the Navigation Bar (Priority: P3)

A user who wants more room presses a button to collapse the navigation bar to a strip of icons. The
page uses the freed space. Pressing the same button expands the bar again. In a narrow window, the bar
is out of the way until the user opens it with the same button.

**Why this priority**: It makes the app more comfortable, especially in small windows, but users can
reach everything without it on a wide window.

**Independent Test**: In a wide window, press the button and confirm that the bar shrinks to icons and
the page widens. Press it again and confirm that the full bar returns.

**Acceptance Scenarios**:

1. **Given** the full bar is shown in a wide window, **When** the user presses the button, **Then** the
   bar shrinks to a strip with only icons, and the page uses the freed space.
2. **Given** the strip is shown, **When** the user points at its icon or moves keyboard focus to it,
   **Then** a tooltip shows "Income/Expense".
3. **Given** the strip is shown, **When** the user chooses its icon, **Then** the Income/Expense page
   opens and the bar stays collapsed.
4. **Given** the strip is shown, **When** the user presses the button, **Then** the full bar returns.
5. **Given** a window less than 768 pixels wide, **When** the user opens the app, **Then** no bar or
   strip is shown and the page uses the full width.
6. **Given** a window less than 768 pixels wide with the bar opened over the page, **When** the user
   chooses "Income/Expense" or the Pocket name, presses Escape, or presses its button, **Then** the
   bar closes. Only choosing a different page changes the page.
7. **Given** keyboard focus is on the bar's button, **When** the user presses Enter, **Then** the bar
   collapses or expands, focus stays on the button, and a screen reader says the new state.
8. **Given** a narrow window with the bar open and keyboard focus inside it, **When** the user presses
   Escape, **Then** the bar closes and focus moves to its button.

### Edge Cases

- **More than 10 entries**: only the 10 most recently added are listed. The Total Balance still counts
  every entry, and the full list stays on the Income/Expense page.
- **Entry dated in the past**: it is listed by when it was added, so the dates in the home page's list may
  not be in order. The full list on the Income/Expense page stays ordered by date and time.
- **Entry edited**: it keeps its place in the home page's list, even if its date and time changes.
- **Saved data cannot be loaded**: the home page shows an error and "Try again" instead of the Total
  Balance and list, never ₱0.00 or an empty list. The navigation bar still works.
- **Entries are still loading**: the home page says so, and shows no balance or empty-list message.
- **Notification showing when the user changes page**: it stays for its full time.
- **Form or delete question open**: the navigation bar, its button, and the Pocket name cannot be used
  until it is closed, so nothing typed is lost by accident and every save finishes on the same page.
- **User chooses the page they are already on**: the page stays as it is. In a narrow window, the bar
  closes.
- **App closed with the navigation bar collapsed**: the next time it starts in a window at least 768
  pixels wide, the full bar is shown.
- **Window resized across 768 pixels**: below it, the bar disappears. At or above it, the bar returns to
  how the user last left it in a wide window. The page stays as it is.
- **Window resized while keyboard focus is in the bar**: if the bar disappears, focus moves to its button.
- **Entry saved, but the balance and list cannot be updated**: both pages say that the change was saved
  and offer "Try again", instead of showing old numbers.
- **Very long note**: shortened to 2 lines on the home page, and shown in full on the Income/Expense page.
  Line breaks in the note count as lines.
- **Very large balance**: wraps within the page, with nothing cut off.
- **Window too short to show the whole page**: the page scrolls, while the navigation bar and its
  button stay in reach. *(Changed by [006 FR-050](../006-track-loans/spec.md): first of all, each part of the page scrolls on its own.)*

## Requirements *(mandatory)*

### Functional Requirements

**Home page**

- **FR-001**: The app MUST open on the home page every time it starts.
- **FR-002**: The home page MUST show the Total Balance of all saved entries first, with the largest text
  on the page, and the list of entries below it, at every window size. The Total Balance MUST follow
  the [Log Income and Expenses](../001-log-income-expenses/spec.md) rules for calculating and showing it.
  *(Changed by [005 FR-026](../005-plan-budgets/spec.md): in wide windows, the list shares its row with the budget overview.)*
- **FR-003**: The home page MUST list the 10 most recently added entries, last added first, or all of them
  when there are fewer than 10. An entry's own date and time MUST NOT affect this, and editing an entry
  MUST NOT change its place. The list MUST be headed "Recently added". The order of the list on the
  Income/Expense page does not change.
- **FR-004**: Each listed entry MUST show its type, amount, category, date and time, and note if
  present, in the same form as on the Income/Expense page, except that a note longer than 2 lines MUST be
  shortened to 2 lines ending with "…". Screen readers MUST still get the whole note. Income and
  expenses MUST be distinguishable by more than color alone. *(Changed by
  [005 FR-030](../005-plan-budgets/spec.md): beside the budget overview, the parts of an entry can be arranged
  differently.)*
- **FR-005**: The home page MUST only display entries, with no action on them. Logging, editing, and
  deleting MUST remain on the Income/Expense page. "Recently added" MUST have a "See all" button that
  opens that page.
- **FR-006**: When there are no entries, the home page MUST show a Total Balance of ₱0.00 and a message
  that invites the user to log their first entry on the Income/Expense page. Below it, a "Go to
  Income/Expense" button MUST open that page, and replaces "See all".
- **FR-007**: The home page MUST reflect every entry saved, edited, or deleted before it is shown,
  without the user refreshing it. The form or delete question MUST stay open until the balance and list
  are updated, so that old numbers are never shown.
- **FR-008**: While entries are loading, the home page MUST say so. If loading fails, it MUST show an
  error and a way to try again, and MUST NOT show a zero balance or an empty list. The Income/Expense
  page MUST behave the same, and trying again on one page MUST update both.

**Navigation**

- **FR-009**: The app MUST have a navigation bar on the left side, available from every page. It MUST be as high as
  the window, and hold the Pocket name and the button that collapses it at its top. It is shown
  as a full bar or an icon strip in wide windows (FR-018), and only when opened in narrow ones (FR-019).
- **FR-010**: The navigation bar MUST contain exactly one page button, with an icon and the label
  "Income/Expense", which opens the page for logging, viewing, editing, and deleting entries. *(Extended by
  [007 FR-001](../007-sakura-mode/spec.md): the toggle "Sakura Mode" is at the bottom of the bar, and by
  [008 FR-001](../008-light-mode/spec.md): the one for the light mode is above it.)*
- **FR-011**: The Pocket name MUST be visible at the top of every page, and choosing it MUST open the home
  page. It MUST get a soft highlight when it is pointed at or has keyboard focus, and a tooltip that
  says "Go to home page".
- **FR-012**: When the Income/Expense page is open, its button MUST be solid white with a black icon and
  text, in the full bar and in the strip. The button that collapses the bar and the Pocket name MUST
  look quieter. Pages MUST NOT show their name as a visible heading. *(Changed by
  [007 FR-006](../007-sakura-mode/spec.md): it is solid pink in the Sakura theme, and by
  [008 FR-008](../008-light-mode/spec.md): it is solid black with white text in the light mode.)*
- **FR-013**: Everything users could do on the Income/Expense page before this feature MUST still be
  possible there, with the same layout, rules, and results.
- **FR-014**: While the form or the delete question is open, users MUST NOT be able to change page.
- **FR-015**: A notification MUST stay for its full time when the user changes page. It MUST appear in
  the middle of the top of the window, without covering the Pocket name or the bar's button.

**Collapsing and expanding the navigation bar**

- **FR-016**: A button that is visible on every page MUST collapse and expand the navigation bar. It MUST
  be beside the Pocket name, or below it in the strip. In narrow windows, the Pocket name MUST be in the upper
  left corner and the button in the upper right one, and both MUST stay there when the bar opens and closes. It MUST be an icon with a tooltip that says "Collapse
  navigation bar" or "Expand navigation bar", whichever it will do.
- **FR-017**: Tooltips MUST appear when a control is pointed at or has keyboard focus, and MUST NOT be the
  only way for screen readers to get the control's name.
- **FR-018**: In windows at least 768 pixels wide, the full bar MUST be shown when the app starts, and MUST
  sit beside the page without covering it. Collapsing it MUST shrink it to a strip that shows only
  icons, each with a tooltip, and give the freed space to the page. The user's choice MUST last until
  the app is closed.
- **FR-019**: In windows less than 768 pixels wide, no bar or strip MUST be shown until the user opens it
  with the button. The bar MUST then open over the page and cover the whole window. It MUST close when the
  user chooses any page, including the one already open, presses Escape, or presses its button.
  While closed, it MUST also be out of reach of the keyboard and screen readers.
- **FR-028**: Both pages MUST fill the space that the navigation bar leaves, at every window size.
- **FR-025**: The bar MUST expand, collapse, open, and close with an animation of about 0.2 seconds, or
  instantly for users whose system asks for less motion.

**Usability**

- **FR-020**: Both pages and the navigation bar MUST be fully usable at every window width from 360
  pixels and window height from 480 pixels up: all content readable and every control reachable, with no
  horizontal scrolling, clipping, or unintended overlap.
- **FR-021**: Every action MUST be possible with the keyboard alone, with visible focus. After a page
  change, focus MUST move to the start of the page area. When the bar closes without a page change,
  focus MUST be on its button if it was inside the bar.
- **FR-022**: Screen readers MUST be able to identify the navigation bar, the name of the current page,
  and whether the bar is expanded or collapsed, and MUST say the page's name after a page change.
- **FR-023**: The feature MUST meet WCAG 2.1 level AA and follow the project's design rules. For the
  hierarchy rules, this means that:
  - the Total Balance has the largest text on the home page;
  - section headings are larger than main text;
  - secondary text is smaller or dimmer than main text;
  - in the navigation bar, only the open page's button is solid white. *(Changed by
    [007 FR-006](../007-sakura-mode/spec.md): solid pink in the Sakura theme, where the switch of the toggle is too while
    it is on.)*
- **FR-024**: The feature MUST work on Windows, macOS, and Linux desktops.
- **FR-026**: All text that users see MUST say "entry" or "entries", not "transaction".
- **FR-027**: The exact texts, sizes, and behavior in the [UI contract](./contracts/ui.md) are part of these
  requirements.

### Key Entities

No new information is stored. The home page uses what already exists:

- **Entry**: One record of money received or spent, called a "transaction" in the request. Has a type,
  amount, category, optional note, and date and time.
- **Total Balance**: All saved income minus all saved expenses.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users see their Total Balance and most recently added entries on opening the app, with no
  clicks or key presses.
- **SC-002**: With 10,000 saved entries, the home page shows its balance and list within 1 second of
  being opened from another page, and within 2 seconds of starting the app. The start is measured with an
  optimized build on the project owner's computer.
- **SC-003**: The Total Balance and entries on the home page match the saved entries exactly in 100% of
  checks, including after logging, editing, deleting, and restarting.
- **SC-004**: Users can reach the Income/Expense page from the home page in one action in a
  wide window, and in two in a narrow one.
- **SC-005**: At least 90% of first-time users can open the Income/Expense page, return to the home page,
  and collapse and expand the navigation bar without help, measured with at least 10 people who have not
  used the app. They are told only what to achieve, such as "log an expense, then go back to your
  balance", and not where the controls are.
- **SC-006**: Every action available before this feature can still be completed.

## Assumptions

- This feature builds on [Log Income and Expenses](../001-log-income-expenses/spec.md), and its rules for
  entries, amounts, dates, and the Total Balance still apply.
- "Income/Expense" opens the app's existing screen, which keeps its full list and Log
  button. The Total Balance is shown only on the home page.
- A Home button in the navigation bar is out of scope. The Pocket name is the way back to the home page.
- "Collapsed and hidden" means an icon strip in a wide window, and no bar in a narrow one.
- Without visible page headings, the marked button shows which page is open. In a narrow window, the
  content of the page shows it: the Total Balance on one, and the Log button on the other.
- Editing, deleting, or opening an entry from the home page is out of scope.
- Saving the state of the navigation bar between sessions is out of scope.
- Other pages, charts, budgets, searching, and filtering are out of scope.
