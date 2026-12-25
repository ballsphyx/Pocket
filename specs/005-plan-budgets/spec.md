# Feature Specification: Plan Budgets

**Feature Branch**: `005-plan-budgets`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "Budgeting feature where users can choose a date range or preset ranges. A budget form has these forms: Date, Expected Income, Name, Expenses with categories. The date range will show the number of days between start and end of the date range. Add a navlink to "Budget" in the sidebar in home page. As well a quick overview of the budgetary in the home page sharing a space next to recent added entries. 70% budgetary and 30% recent transactions."

This builds on [Log Income and Expenses](../001-log-income-expenses/spec.md) (001), [Home Page](../002-home-page/spec.md)
(002), [Manage Accounts](../003-manage-accounts/spec.md) (003), and
[Edit Account Balances](../004-edit-account-balance/spec.md) (004).

In this document:

- A **budget** is a plan for a date range: the income a user expects, and how much they plan to spend per category.
- **Planned** is what the user entered in the budget. **Spent** and **received** come from the expenses and income they
  log.
- **Not planned** is the part of what is spent whose category is not in the budget.
- **Left** is what is planned for one category minus what is spent on it.
- **Remaining** is the expected income minus everything spent within the dates of the budget, whether it was planned or not.
- A budget is **current** when today is in its date range, **upcoming** when it starts later, and **ended** when its last
  day has passed.

## Clarifications

### Session 2026-12-24

- Q: Does a budget compare the plan with what the user actually logs? → A: Yes. It shows how much is spent and left per category, and updates by itself when entries change.
- Q: Which preset date ranges are offered? → A: One week, half a month (15 days), one month, and one year, each in its full length from today. This replaces an earlier answer, by which they were the current calendar week, half-month, month, and year.
- Q: How are the dates chosen in the form? → A: With one dropdown that has the presets and "Custom range". Only a custom range has a start and an end date to fill in.
- Q: Can two budgets cover the same days? → A: Yes. Each counts on its own. The home page shows the current budget that ends soonest, with a way to see all of them.
- Q: When a budget's dates are over, how do users get the budget for the next period? → A: With a "Copy" action on a budget. It opens the form with the same name, expected income, and planned expenses, and with the dates of the next period. Budgets do not repeat by themselves.
- Q: Is spending more than planned shown in red? → A: Yes. By how much a category or the total is over, and its bar, are red, together with the words. The design rules are extended for this.
- Q: Does spending in a category that is not in the budget lower what is left in total? → A: Yes. A budget deducts all spending within its dates from the expected income only. With a Total Balance of ₱800.00 and an expected income of ₱600.00, spending ₱300.00 in a planned category and ₱200.00 in an unplanned one leaves a Total Balance of ₱300.00 and ₱100.00 remaining in the budget.
- Q: Can a budget be saved when its planned expenses add up to more than its expected income? → A: Yes. The form says by how much, but does not stop the user from saving.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Plan a Budget (Priority: P1)

A user is paid at the start of the month and wants to decide where the money goes. They choose "Budget" in the
navigation bar and add a budget. They choose "1 month" and see that it has 31 days, name it "December", expect ₱20,000.00
of income, and plan ₱6,000.00 for Food and ₱2,000.00 for Transport. After saving, the budget is on the Budget page.

**Why this priority**: Nothing else in this feature is possible without a budget.

**Independent Test**: Open the Budget page from the navigation bar, add a budget with a preset range and two categories,
and confirm that it is listed with its name, dates, number of days, expected income, and planned amounts, also after a
restart.

**Acceptance Scenarios**:

1. **Given** any page is open, **When** the user chooses "Budget" in the navigation bar, **Then** the Budget page opens and
   its button is marked as the current page.
2. **Given** no budgets exist, **When** the user opens the Budget page, **Then** a message says so and offers to add one.
3. **Given** today is December 24, 2026, **When** the user chooses "1 month" in the form, **Then** the form shows
   December 24, 2026 to January 23, 2027 and "31 days", without fields for the dates.
4. **Given** today is December 24, 2026, **When** the user chooses "Half a month", **Then** the form shows December 24, 2026 to
   January 7, 2027 and "15 days".
5. **Given** the form is open, **When** the user chooses "Custom range", **Then** two fields appear with the dates that were
   chosen before. With a start of December 24 and an end of January 5, the form shows "13 days" at once.
6. **Given** a form with a name, dates, an expected income of 20000, Food at 6000, and Transport at 2000, **When** the user
   views it, **Then** it shows that ₱8,000.00 is planned and ₱12,000.00 of the expected income is left to plan.
7. **Given** that form, **When** the user saves it, **Then** the form closes, a confirmation names the budget, and it is
   listed on the Budget page with everything that was entered.
8. **Given** the form is open, **When** the user saves without a name, with an end before the start, or without any
   planned expense, **Then** nothing is saved, each field that needs fixing has a message, and the entered values are kept.
9. **Given** an expected income of 5000, **When** the planned expenses come to ₱6,000.00, **Then** the form says that this is
   ₱1,000.00 more than the expected income, and the budget can still be saved.

---

### User Story 2 - See How a Budget Is Going (Priority: P2)

On December 24, the user wonders whether they can still eat out this month. The Budget page shows that ₱4,500.00 of the
₱6,000.00 for Food is spent and ₱1,500.00 is left, that ₱7,000.00 of the expected income remains in total, and that the
budget has 8 days left.

**Why this priority**: Comparing the plan with reality is what makes a budget useful day to day, but it needs a budget
first.

**Independent Test**: With a current budget of ₱3,000.00 for Food, log an expense of ₱1,200.00 for Food within its dates, and
confirm that the budget shows ₱1,200.00 spent and ₱1,800.00 left, and that deleting the expense restores ₱3,000.00.

**Acceptance Scenarios**:

1. **Given** a current budget with ₱3,000.00 for Food, **When** the user logs an expense of ₱1,200.00 for Food dated within
   its range, **Then** the budget shows ₱1,200.00 of ₱3,000.00 spent and ₱1,800.00 left for Food.
2. **Given** the same budget, **When** the user logs a Food expense dated the day before its first day or the day after its
   last day, **Then** the budget does not change.
3. **Given** the same budget, **When** the user logs a Food expense at 12:00 AM on its first day or 11:59 PM on its last day,
   **Then** it counts.
4. **Given** a budget with ₱3,000.00 for Food of which ₱3,200.00 is spent, **When** the user views it, **Then** it says
   that Food is over by ₱200.00, in red, and the bar of Food is full and red.
5. **Given** a budget without a plan for Health, **When** the user logs an expense of ₱500.00 for Health within its dates,
   **Then** it is shown as not planned, and ₱500.00 less of the expected income remains.
6. **Given** a budget with an expected income of ₱20,000.00, **When** the user logs income of ₱15,000.00 within its dates,
   **Then** it shows ₱15,000.00 of ₱20,000.00 received, and what remains does not change.
7. **Given** a current budget, **When** the user logs a transfer or changes the balance of an account directly, **Then** the
   budget does not change.
8. **Given** two budgets that both include today, **When** the user logs an expense dated today, **Then** it counts in both.
9. **Given** a Total Balance of ₱800.00 and a current budget with an expected income of ₱600.00 and a plan for Food, **When** the
   user logs expenses of ₱300.00 for Food and ₱200.00 for Health, which is not planned, **Then** the Total Balance is ₱300.00
   and ₱100.00 remains in the budget.
10. **Given** a budget with an expected income of ₱600.00, **When** ₱650.00 is spent within its dates, **Then** the budget says
    that it is over by ₱50.00, in red, and its bar is full and red.

---

### User Story 3 - See the Budget on the Home Page (Priority: P3)

When the user opens Pocket, they see at a glance how the current budget is going, next to the entries they added last.

**Why this priority**: It saves opening another page, but the same information is on the Budget page.

**Independent Test**: With a current budget and some entries, open the home page in a window of 1000 by 760 pixels, and confirm
that the budget overview takes 70% of the row and "Recently added" 30%, side by side.

**Acceptance Scenarios**:

1. **Given** a current budget, **When** the user opens the home page in a wide window, **Then** below the Total Balance and the
   accounts, an overview of the budget takes 70% of the width and "Recently added" the other 30%, beside each other.
2. **Given** the same budget, **When** the user views the overview, **Then** it shows the budget's name, dates, days left,
   what remains of the expected income, what is spent in total, the income received, and
   the categories with the largest share of their plan spent.
3. **Given** a narrow window, **When** the user opens the home page, **Then** the overview is above "Recently added", and each
   takes the full width.
4. **Given** "December" (to December 31) and "Christmas trip" (to December 26) both include today, **When** the user opens the
   home page, **Then** "Christmas trip" is shown, because it ends first.
5. **Given** an overview is shown, **When** the user chooses "See all", **Then** the Budget page opens.
6. **Given** no budget includes today, **When** the user opens the home page, **Then** the overview says so and offers to go to
   the Budget page.
7. **Given** a current budget, **When** the user logs, edits, or deletes an expense within its dates and returns to the home
   page, **Then** the overview has the new amounts.

---

### User Story 4 - Correct, Copy, or Delete a Budget (Priority: P4)

The user gets less income than expected. They edit the budget, lower the amounts for some categories, and save. At the end of
the month, they copy it to get the budget for the next month without entering everything again. Later they delete an old
budget that they no longer need.

**Why this priority**: Plans change, but users can start with the other stories.

**Independent Test**: Edit the dates and one planned amount of a budget and confirm that what is spent and left follows, then
delete it and confirm that every entry and balance is unchanged.

**Acceptance Scenarios**:

1. **Given** a saved budget, **When** the user chooses to edit it, **Then** the form opens with all of its values.
2. **Given** a budget with ₱3,000.00 for Food of which ₱1,200.00 is spent, **When** the user changes Food to 2000 and saves,
   **Then** ₱800.00 is left for Food.
3. **Given** a saved budget, **When** the user changes its dates and saves, **Then** exactly the entries in the new range count.
4. **Given** the user has changed something in the form, **When** they cancel, **Then** they are first asked whether to discard
   the changes, and the saved budget is unchanged.
5. **Given** a saved budget, **When** the user chooses to delete it, **Then** they are asked first, with its name and dates.
   After they confirm, it is gone from every page, and no entry, account, or balance has changed.
6. **Given** "Monthly" for December 1 to December 31, 2026, **When** the user chooses to copy it, **Then** the form for a new
   budget opens with the same name, expected income, and planned expenses, and with January 1 to January 31, 2027.
7. **Given** that form, **When** the user changes Food and saves, **Then** there is a second budget with the new amount, and
   the budget for December is unchanged.
8. **Given** a budget of 10 days that ends on December 26, **When** the user copies it, **Then** the form has the 10 days from
   December 27 to January 5.

### Edge Cases

- **Range of one day** (start and end are the same): accepted, and shown as "1 day".
- **"1 month" or "1 year" when the next one does not have this day**: the range ends on the day before the last day of that month. January 31
  gives January 31 to February 27, 2027.
- **Preset across two months or years**: the range simply continues, such as December 28 to January 3.
- **Dates of a custom range that are also those of a preset**: "Custom range" stays chosen, so that the fields do not go away while the user
  fills them in.
- **Preset that would end after December 31, 9999**: not offered.
- **Start or end not filled in or not a real date**: no number of days is shown, and saving gives a message.
- **Budget entirely in the past or future**: accepted. A past one shows what was already logged in it at once.
- **Expected income of ₱0.00**: not accepted, because the budget would have nothing to spend. A user who lives from savings
  enters the amount that they want to use.
- **More income received than expected**: shown as it is, such as ₱25,000.00 of ₱20,000.00. What remains still starts from the
  expected income, until the user edits it.
- **Same category twice**: not possible. A category that is already in the budget cannot be chosen again.
- **All 9 expense categories used**: no further one can be added.
- **Copy of the budget for February 16 to 28**: the form has March 1 to March 15, because the original is a half of a calendar month.
- **Copy of a budget from December 24 to January 23**: the form has January 24 to February 23, because the original is a month.
- **Copy of a budget that ended long ago**: the form has the period after that budget, not after today. Users can choose a
  preset to change it to the current one.
- **Copy whose dates would be after December 31, 9999**: both dates are left empty, for the user to fill in.
- **Category removed from a budget with money already spent on it**: accepted. The spending is then
  shown as not planned.
- **Two budgets with the same name**: accepted, because their dates tell them apart. Two with the same name and the same dates
  are accepted as well.
- **Two current budgets that end on the same day**: the home page shows the one that starts later, and if that is also the
  same, the one added last.
- **Midnight passes while Pocket is open**: which budgets are current, and the days left, are right the next time a page
  is opened or something is saved or deleted. A form that is open at midnight keeps its dates and presets until it is closed.
  If the new day's information cannot be loaded when a form is about to open, the form does not open, and the page shows the message
  and the way to try again.
- **Exactly the plan or the expected income is spent**: this is not over. ₱0.00 is left or remains, the bar is full, and nothing is red.
- **Sums above the highest amount that can be entered**: calculated and shown exactly, as for balances in 003 FR-006.
- **Planned expense with only a category, only an amount, or neither**: nothing is saved. Each missing part has its own message, and
  users can fill it in or remove the planned expense.
- **Entry moved to another date, category, or type**: every budget that it used to be in or now belongs to is updated.
- **Budget deleted in another window**: a user who tries to save or delete it is told that it no longer exists, and the list is
  updated.
- **Save pressed repeatedly**: only one budget is added.
- **App closes or power is lost while saving**: afterwards the whole budget is saved, or nothing of it is.
- **Very long name, very large amounts, or all 9 categories**: everything stays readable. On the home page, the name can be
  shortened to one line ending with "…", but no amount is shortened.
- **No accounts yet**: budgets can already be made. They show nothing spent or received.

## Requirements *(mandatory)*

### Functional Requirements

**Navigation**

- **FR-001**: The navigation bar MUST have a "Budget" button with an icon, after "Accounts", which opens the Budget page. It
  MUST behave like the other page buttons in the full bar, in the strip, and in narrow windows. *(Extended by
  [006 FR-001](../006-track-loans/spec.md): after it comes "Loans".)*

**Budget form**

- **FR-002**: Users MUST be able to add any number of budgets, each with a name, a start date, an end date, an expected income,
  and planned expenses. All of these MUST be required, and the form MUST show that.
- **FR-003**: The form MUST offer these presets in a dropdown. Each MUST start today, by the date on the computer, and have its full length:

  | Preset | Range |
  |---|---|
  | 1 week | 7 days |
  | Half a month | 15 days |
  | 1 month | To the day before the same day of the next month, or before its last day if it does not have that day |
  | 1 year | The same, with the next year |

- **FR-004**: The last choice in the dropdown MUST be "Custom range", with which users can choose any start and end date themselves. Only
  then MUST the fields for both dates be shown, first with the dates that were chosen before. For a preset, the form MUST show its dates as
  text. A form for a new budget MUST start with "1 month". A form for a saved or copied budget MUST start with the preset that has exactly
  its dates, or else with "Custom range".
- **FR-005**: The form MUST show the number of days in the range as soon as both dates are valid, and update it with
  every change, within the time of SC-006. Both the first and the last day MUST be counted, so December 1 to December 31
  is "31 days". The same number MUST be shown beside the dates of each budget on the Budget page and on the home page.
  The question before deleting shows only the dates.
- **FR-006**: The end date MUST NOT be before the start date. Dates MUST be from January 1, 1900 to December 31, 9999, and MAY be
  in the past or future. There is no other limit on the length of a range.
- **FR-007**: The name MUST be a single line of 1 to 50 characters under the same rules as the name of an account
  (003 FR-002), except that it MAY be the same as that of another budget.
- **FR-008**: The expected income MUST follow the rules for the amount of an entry (001 FR-003 and FR-024), so it MUST be more than
  ₱0.00.
- **FR-009**: Planned expenses MUST be one or more pairs of an expense category from 001 FR-004 and an amount under the rules
  of 001 FR-003. Users MUST be able to add and remove them in the form. Each category MUST be used at most once per budget.
  *(Extended by [006 FR-024](../006-track-loans/spec.md): a planned expense can also be for a loan that the user owes.)*
- **FR-010**: While the user fills in the form, it MUST show the total of the planned expenses, and either how much of the
  expected income is left to plan or by how much the plan is above it. A plan above the expected income MUST be possible to
  save. Both MUST follow every change within the time of SC-006. Planned amounts that are missing or not valid yet MUST be left out of
  the total. Without a valid expected income, only the total MUST be shown.
- **FR-011**: The system MUST NOT save an invalid budget, however it is submitted. Every invalid field MUST be reported at the
  same time with how to fix it, and the entered values MUST be kept. A planned expense without a category, an amount, or both is
  invalid, and MUST NOT be dropped without telling the user.
- **FR-012**: Adding and editing MUST use a form in the middle of the window, with the same rules for opening, closing,
  discarding, focus, and confirmation as the form for an account (003 FR-011). Besides the dates of
  FR-004, the form for a new budget MUST start with an empty name, an empty expected income, and one empty planned expense.
  *(Extended by [006 FR-023](../006-track-loans/spec.md): it also has the loans that are due within its dates.)*

**Comparing the plan with what happened**

- **FR-013**: For each planned category, a budget MUST show what is planned, what is spent, and either what is left or by how
  much it is over. Spent MUST be exactly the sum of all expenses of that category, from every account, whose date is
  from the first to the last day of the budget, both included.
- **FR-014**: Each budget MUST show its expected income, the total spent, and what remains, which MUST be exactly the
  expected income minus the total spent, or by how much it is over when more is spent. The total spent MUST include all
  expenses within its dates, also those whose category is not in the budget. When the amount of those is more than zero,
  it MUST also be shown separately as not planned. Neither the planned expenses nor the income received MUST change what
  remains. *(FR-013 and FR-014 are extended by [006 FR-026](../006-track-loans/spec.md): payments of loans that the user owes also
  count as spent.)*
- **FR-015**: Each budget MUST show the income received next to the expected income. Received MUST be exactly the sum of all
  income entries within its dates.
- **FR-016**: Transfers and balance adjustments MUST NOT count in a budget.
- **FR-017**: Budgets MAY overlap. An entry MUST count in every budget whose dates include it.
- **FR-018**: A budget MUST NOT change or limit entries, accounts, or balances. Expenses above a budget MUST be accepted as
  before.
- **FR-019**: When more is spent than planned for a category, or in total than the expected income, by how much it is
  over MUST be said in words and MUST be red, and so MUST its bar. Spending exactly that much is not over. All other
  amounts of a budget MUST be neutral, and so MUST the message about a plan above the expected income (FR-010), which is
  not an error. For each planned category, the share of its plan that is spent MUST be shown as a bar, and so MUST the
  share of the expected income that is spent in total. A bar is full at 100% and above.

**Budget page**

- **FR-020**: The Budget page MUST list every budget with its name, dates, number of days, whether it is current, upcoming, or
  ended, and its totals from FR-014 and FR-015. A current budget MUST also show how many days are left, counting today.
  *(Extended by [006 FR-045](../006-track-loans/spec.md): also the loans that are due within its dates and not planned.)*
- **FR-021**: Current budgets MUST come first, the one that ends soonest first and, when two end on the same day, the one that starts
  later first. Then MUST come upcoming ones, the one that starts soonest first, and then ended ones, the one that ended last first.
  When these are the same, the one added last MUST come first. The planned categories of a budget MUST be in the order of 001 FR-004.
- **FR-022**: Users MUST be able to show and hide the categories of each budget on the page. Those of the first budget in the list
  MUST be shown when the page opens. Those of a budget that was just added or copied MUST be shown too. All others MUST stay as the
  user left them until the page is left. The total of the planned expenses MUST be shown together with the categories.
- **FR-023**: When there are no budgets, the page MUST say so. Whenever the budgets are loaded, an "Add budget" button MUST be on the
  page and stay in reach while the list scrolls. While they are loading or could not be loaded, it MUST NOT be shown, because the form
  could not start with the dates of FR-004.
- **FR-024**: Users MUST be able to edit every value of a budget, under the same rules as a new one.
- **FR-025**: Users MUST be able to delete a budget after a confirmation that shows its name and dates. Deletion is permanent, and
  MUST NOT change anything except the budget.
- **FR-038**: Users MUST be able to copy a budget on the Budget page. This MUST open the form for a new budget, filled in with the
  name, expected income, and planned expenses of the original. The dates MUST be the period right after the original: the next
  half of a calendar month when the original is exactly one, the next month or year when the original is exactly one from any day on, and
  otherwise as many days as the original has. It MUST start on the day after the end of the original. Everything MUST be changeable before saving. Nothing MUST be saved until the user does so, and the original
  MUST NOT change. Closing the form MUST ask for confirmation first only when something in it was changed.
  *(Extended by [006 FR-027](../006-track-loans/spec.md): planned expenses for loans follow the new dates.)*

**Home page**

- **FR-026**: Below the Total Balance and the accounts, the home page MUST show a budget overview and "Recently added".
  When the page area is at least 720 pixels wide, which includes a window of 1000 pixels with the full navigation bar,
  they MUST be beside each other. The overview MUST be on the left with 70% of the width that they share, and "Recently
  added" on the right with 30%, each within 1 percentage point. Both MUST be equally high, and the page MUST scroll as a
  whole. In narrower page areas, the overview MUST be above "Recently added", both at full width. While loading and
  after a failure, FR-034 applies instead.
  *(Extended by [006 FR-047](../006-track-loans/spec.md): an overview of loans is below that of the budget. Changed by 006 FR-050: each part scrolls on its own instead of the page.)*
- **FR-027**: The overview MUST show the current budget that ends soonest. When two end on the same day, it MUST show the one that
  starts later, and then the one added last.
- **FR-028**: The overview MUST show the budget's name, dates, number of days, days left, totals from FR-014 and FR-015,
  and the 4 planned categories with the largest share of their plan spent, or all of them when there are fewer. When
  shares are the same, the category with the larger plan MUST come first, and then the one that is first in the order of
  001 FR-004.
- **FR-029**: The overview MUST have a "See all" button that opens the Budget page. Without a current budget, it MUST
  say so and offer to go to the Budget page instead, in the same way whether there are other budgets or none at all.
  Budgets MUST NOT be changed on the home page.
- **FR-030**: "Recently added" MUST keep its content and order. At 30% of the width, its entries MUST stay readable: text MUST
  have the same sizes as in a wide list, nothing MAY overlap or be cut off, and names and amounts MAY wrap. Only notes MAY be shortened,
  to 2 lines as before (002 FR-004).
- **FR-031**: The Total Balance MUST stay the most prominent content of the home page (002 FR-002). It MUST have the
  largest text on the page, and what remains in the budget MUST have smaller text.

**General**

- **FR-032**: Budgets MUST remain after the app is closed and reopened. Adding, editing, and deleting one MUST be applied fully or
  not at all, also when the app stops during it.
- **FR-033**: Every amount of every budget, on both pages, MUST be up to date after an entry or budget is added, edited, or deleted,
  without the user refreshing it. Nothing may change when that is rejected, cancelled, or fails.
- **FR-034**: Loading and failures MUST be handled as on the other pages (002 FR-008, 003 FR-039 and FR-040). An amount
  of ₱0.00 MUST NOT be shown in place of one that could not be loaded. Until everything is loaded, or when that fails,
  the home page MUST show only "Recently added", at full width, with the message and the way to try again.
- **FR-035**: Finished actions MUST be confirmed by a notification that names the budget.
- **FR-036**: All accounts, entries, transfers, and balance adjustments that exist when this feature is introduced MUST stay
  unchanged. This MUST need no action by the user.
- **FR-037**: Everything in this feature MUST be fully usable at every window width from 360 pixels and window height from 480 pixels
  up, without horizontal scrolling, clipping, or unintended overlap, and with the keyboard alone. It MUST meet WCAG 2.1 level AA,
  follow the project's design rules, and work on Windows, macOS, and Linux.

### Changes to Earlier Features

All other rules of the earlier features still apply.

| Earlier rule | Now |
|---|---|
| 003 FR-008: the navigation bar has "Home", "Income/Expense", and "Accounts" | It also has "Budget" (FR-001) |
| 002 FR-002: the list of entries is below the Total Balance at full width | It is still below it, but shares its row with the budget overview in wide windows (FR-026) |
| 002 FR-004: listed entries look the same as on the Income/Expense page | The parts of an entry can be arranged differently in the narrow column. They stay the same. |

### Key Entities

- **Budget**: A plan for a range of days. Has a name, a first and a last day, an expected income, and one or more planned expenses.
- **Planned expense**: How much a user plans to spend on one expense category in one budget. Belongs to exactly one budget.
- **Entry**: As in 001. It is not linked to a budget. Its date, type, and category decide in which budgets it counts.

What is spent, received, left, and remaining is always calculated from the entries and never entered by the user. "Left" is
used for a category, and "remaining" for the whole budget.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 90% of users who have not used the feature before can add a budget with a preset range and three categories
  without help, in under 90 seconds from the home page to the confirmation, measured with at least 10 people who are told only what to
  achieve.
- **SC-002**: At least 90% of the same people can say within 10 seconds of opening the home page how much remains in the
  current budget.
- **SC-003**: In 100% of checks, the spent, received, and remaining amounts of every budget are exactly what follows from the entries that belong to it.
  There is a check after each of at least 1,000 random changes that mix budgets with overlapping dates, entries, transfers, and balance
  adjustments, and after a restart.
- **SC-004**: The number of days, the range of every preset, and the dates of a copied budget are right for every day from January 1, 2024 to December 31, 2028.
- **SC-005**: 100% of attempts to save an invalid budget are refused, with a message for each field that needs fixing.
- **SC-006**: With 10,000 entries, 1,000 transfers, 20 accounts, and 100 budgets that each cover every entry and plan all 9 categories:
  - every change is shown within 1 second, from confirming it to seeing the new amounts;
  - the home page is shown within 2 seconds of starting the app, also the first time after the update, when there are no budgets yet;
  - the number of days and the totals in the form follow every change of a field within 0.1 seconds.

  All three are measured as the start in 002 SC-002: with an optimized build on the project owner's computer.
- **SC-007**: Adding, editing, and deleting budgets changes no entry, account, or balance in 100% of checks.

## Assumptions

- "Expenses with categories" means a planned amount per expense category that Pocket already has. Adding categories of one's own is out
  of scope.
- "Expected income" is one amount for the whole budget, not split by income category or account. It is what the budget has to spend, and
  is never added to the Total Balance.
- "Recent transactions" is the existing "Recently added" list, which keeps its name, because the app says "entry" and "transfer".
- The 70% and 30% are shares of the width. They cannot be read in narrow windows, so both parts are below each other there.
- The number of days includes the first and the last day, because entries on both count.
- A budget keeps its dates and not the preset, so a budget for "1 month" does not move on to the next month. Users get the next one by
  copying it. Budgets that repeat by themselves, and moving what is left to the next one, are out of scope.
- Budgets cover all accounts together. Budgets per account are out of scope.
- A budget only informs. Blocking expenses, reminders, and notifications about nearly used budgets are out of scope.
- The project owner approved extending the design rules, so that red can also mean that more is spent than planned.
