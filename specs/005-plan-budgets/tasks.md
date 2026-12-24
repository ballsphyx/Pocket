# Tasks: Plan Budgets

**Input**: Design documents from `/specs/005-plan-budgets/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Required. Constitution principles V and VI call for tests before code, at unit, integration, and end-to-end level.

**Organization**: Tasks are grouped by user story, so that each story can be built and tested in turn.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task in the same group)
- **[Story]**: The user story the task belongs to
- "Failing tests" means the tests are run and seen to fail for the expected reason before the code is written
- Rust unit tests sit inside the file they cover; frontend unit tests sit beside it
- A check that protects behavior that already works may pass at once. Note which ones do
- In Rust, add only the empty types and functions needed for a new test to compile, so that it fails on its check and other tests still run
- "All checks" means every command under "Automated checks" in `specs/005-plan-budgets/quickstart.md`
- Exact texts and behavior come from `specs/005-plan-budgets/contracts/ui.md`, exact types and error messages from `specs/005-plan-budgets/contracts/tauri-commands.md`, and every look from `Designs/design.md`
- A field written as `Budget.name` or `Planned expense.category` is defined under that name in `specs/005-plan-budgets/data-model.md`
- Tests that depend on today's date choose it themselves in unit tests. Integration and end-to-end tests work out their dates from the real one, so that they pass on every day of the year
- End-to-end tests open real windows. Close each window before opening the next, and never run two at once

## Phase 1: Setup

**Purpose**: A known good starting point. There is nothing to install.

- [X] T001 Run all checks from `specs/005-plan-budgets/quickstart.md` on the uncommitted icon buttons (`src/components/RowActions.tsx`) and the sidebar that covers narrow windows (`src/navigation/NavigationBar.tsx`) before changing any other code. Fix what fails, and note the results, so that later failures can be told apart
- [X] T002 Ask the project owner to agree to commits, then commit the icon buttons, the sidebar, and the documents in `specs/005-plan-budgets/` separately, each with the changes to `Designs/design.md` and `.specify/memory/constitution.md` that belong to it: version 1.9.0 with the icon buttons, and 1.10.0 (red for spending above a budget) and 1.11.0 ("Copy" and notifications for budgets) with the documents. Each message says why the rules changed, as the constitution requires. Without agreement, leave them uncommitted and go on (depends on T001). **Result**: The owner chose no commits, so everything stays uncommitted
- [X] T003 Add the empty module `src-tauri/src/budgets/mod.rs` with `model.rs`, `date_range.rs`, `validation.rs`, and `repository.rs` beside it, and list it in `src-tauri/src/lib.rs` (depends on T001)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The database and Rust know budgets, and the overview contains them with every amount. Nothing in the app can make one yet, so users see no difference.

**⚠️ CRITICAL**: No story can start until this phase is complete

### Tests for the foundation

> Write these first and see them fail

- [X] T004 [P] Extend `src-tauri/tests/migration.rs` with failing tests on databases made by hand with the SQL of migration steps 1 to 3 and `user_version` 3. With none, one, and 10,000 rows of income, expenses, transfers, and balance adjustments in several accounts: every value, ID, and balance stays the same, and there are no budgets. When the step fails, such as because a table `budgets` already exists, every command that uses the database returns `storage`, nothing has changed, and it works once the cause is gone. Stopping a second process at different moments during the step leaves every row unchanged. Databases from steps 1 and 2 still end up as before, and one from a newer version is still refused
- [X] T005 [P] Extend `src-tauri/tests/database.rs` with failing checks that the new tables accept the lowest and highest values, and refuse each value that breaks a rule of `Budget.start_date`, `Budget.end_date`, `Budget.expected_income_centavos`, `Planned expense.budget_id`, `Planned expense.category` (the same one twice), or `Planned expense.amount_centavos` in data-model.md. Deleting a budget deletes its planned expenses, and its ID is not used again
- [X] T006 [P] Write failing unit tests in `src-tauri/src/budgets/date_range.rs`, each given its own "today": the four presets; for every day from January 1, 2024 to December 31, 2028, each preset includes the day, has the right number of days, and is followed by a copy that is exactly the next one (SC-004); February in leap years; a week across two years; the number of days for one day and for the longest range; status and days left on the day before, the first, the last, and the day after; the range of a copy for 10 days, a part of a month, and one that would end after December 31, 9999
- [X] T007 [P] Add `tests/fixtures/budget.json` with an overspent category, spending that was not planned, and a range that crosses into another year. Add budgets, presets, and `today` to `tests/fixtures/overview.json`, and the new fields, two of them with an `index`, to `tests/fixtures/validation-error.json`. Write failing shared-example tests for them in `src-tauri/src/budgets/model.rs`, `src-tauri/src/entries/repository.rs`, and `src-tauri/src/error.rs`. Check the same files in `src/api/commands.test.ts`, and see `npm run typecheck` fail
- [X] T008 Write failing unit tests in `src-tauri/src/budgets/model.rs`: planned, spent, received, left, remaining, and not planned from sums per day; nothing spent, exactly the plan, and one centavo more; sums above the highest amount that can be entered, without rounding; the order of FR-021 with every tie; and the up to four categories of FR-028 with every tie, also when two shares differ only in the last centavo of the largest amounts (depends on T007)
- [X] T009 Add a helper to `src-tauri/tests/common/mod.rs` that adds a budget straight to the database. With it, write failing integration tests in the new `src-tauri/tests/budget_progress.rs` through `get_overview`: expenses at 12:00 AM of the first and 11:59 PM of the last day count, and those one minute outside do not; every account counts; transfers and balance adjustments do not; an expense above the plan and the expected income is accepted (FR-018); overlapping budgets both count an entry; adding, editing (amount, date, category, type), and deleting an entry changes every budget that it was or is in; the example of Story 2 scenario 9; the four presets and `today` are there; everything is the same after a restart; no name or amount is written to the output (depends on T007)

### Implementation of the foundation

- [X] T010 Add migration step 4 to `src-tauri/src/database.rs` as tried in `specs/005-plan-budgets/research.md` section 1. Give the tables the rules that data-model.md defines for `Budget.id`, `Budget.start_date`, `Budget.end_date`, `Budget.expected_income_centavos`, `Planned expense.budget_id`, `Planned expense.category`, and `Planned expense.amount_centavos`. Do not change steps 1 to 3 (depends on T004, T005)
- [X] T011 [P] Move the rules for one line of 1 to 50 characters, with their messages and tests, from `src-tauri/src/accounts/validation.rs` to the new `src-tauri/src/names.rs`, and list it in `src-tauri/src/lib.rs`. That a name is unique stays with the accounts. Existing tests must pass unchanged
- [X] T012 [P] Move the rules for an amount, with their messages and tests, from `src-tauri/src/entries/validation.rs` to `src-tauri/src/pesos.rs`. Existing tests must pass unchanged
- [X] T013 Write presets, number of days, status, days left, and the range of a copy in `src-tauri/src/budgets/date_range.rs`, without a panic for any date (depends on T006)
- [X] T014 [P] Add the new fields and the optional `index` to `src-tauri/src/error.rs`. Errors without one are sent exactly as before (depends on T007)
- [X] T015 Write the budget, its planned expenses, its calculated amounts, the order, and the categories of FR-028 in `src-tauri/src/budgets/model.rs` (depends on T008, T013)
- [X] T016 Read budgets and the sums per day, type, and category in `src-tauri/src/budgets/repository.rs` as in `specs/005-plan-budgets/research.md` section 2. Add them, the presets, and `today` to the overview in `src-tauri/src/entries/repository.rs`, all in its one transaction, and pass the date on in `src-tauri/src/commands.rs`. See all Rust tests pass (depends on T009, T010, T015, T014)
- [X] T017 Add the types of the contract to `src/api/types.ts`, and an example budget, presets, and `today` to the default overview in `src/test-helpers.ts`. Change other tests only where `npm run typecheck` needs it (depends on T007)
- [X] T018 Run all checks and fix what fails, starting from the results noted for `specs/005-plan-budgets/quickstart.md` in T001 (depends on T011, T012, T016, T017)

**Checkpoint**: All checks pass. The app looks the same as before, and a budget added by hand is in the overview with the right amounts

---

## Phase 3: User Story 1 - Plan a Budget (Priority: P1) 🎯 MVP

**Goal**: Users can open the Budget page and add a budget.

**Independent Test**: Open the Budget page from the navigation bar, add a budget with a preset range and two categories, and confirm that it is listed with its name, dates, number of days, expected income, and planned amounts, also after a restart.

### Tests for User Story 1

> Write these first and see them fail

- [X] T019 [P] [US1] Add `tests/fixtures/budget-input.json` and `tests/fixtures/budget-preview.json`. Write failing checks of them in `src-tauri/src/budgets/validation.rs` and, for `create_budget` and `preview_budget`, in `src/api/commands.test.ts`
- [X] T020 [US1] Write failing unit tests in `src-tauri/src/budgets/validation.rs` for every rule and message of the validation table in data-model.md: the lowest and highest values; dates that are missing, half filled, not real, too early, too late, and in the wrong order, which is only reported when both are valid; planned expenses with only a category, only an amount, neither, an income category, and the same category twice, each with the right `index`; an empty list; all errors at once in the order of the form; a plan above the expected income is accepted. For the preview: the number of days or none, unfinished amounts left out, no "left to plan" without a valid expected income, and the same result as after saving for valid values (depends on T019)
- [X] T021 [US1] Add `create_budget` and `preview_budget` to `src-tauri/tests/common/mod.rs`. Write failing integration tests in the new `src-tauri/tests/budgets.rs`: a new budget is returned and listed with everything that was entered, also after a restart; two with the same name and dates are both kept; a past one has what was already logged; a refused one and one that cannot be stored change nothing; no entry, account, or balance changes (SC-007); the preview works without a database (depends on T019)
- [X] T022 [US1] Extend `src-tauri/tests/interruption.rs` with a failing test that adds budgets with nine planned expenses and is stopped at different moments: each budget has all nine or is not there (FR-032) (depends on T021)
- [X] T023 [P] [US1] Write failing tests in the new `src/components/DateField.test.tsx`: its label, error, and own required mark, half-filled dates as in `src/components/DateTimeField.test.tsx`, and a date set by code over a half-filled one. Extend `src/components/ChoiceSwitch.test.tsx` with four choices, and add to `src/format/date-time.test.ts` a date without a time and ranges within a year, across two years, and of one day
- [X] T024 [P] [US1] Write failing tests in the new `src/budgets/BudgetForm.test.tsx` and `src/budgets/BudgetFormDialog.test.tsx`: the starting values of FR-012; each preset and which is marked, with both dates but not the presets marked as required; the number of days, also announced, and the totals from the preview, with a late answer to an older request ignored; adding and removing planned expenses with focus as in the UI contract, "Remove" only from two rows on and with a tooltip, "Add category" only up to nine, and no category offered twice; each message beside its own field and row, when it goes away, and focus on the first one; the plan above the expected income in the normal color; what is sent, only once when Save is pressed repeatedly; and the question before discarding, which does not appear after a value is changed back
- [X] T025 [P] [US1] Write failing tests in the new `src/budgets/BudgetPage.test.tsx` for loading, failure, no budgets, and a list with name, dates, number of days, what is spent and received of the expected income and spent of each planned category in the words of the UI contract, such as "₱0.00 of ₱20,000.00 spent", and the total planned; showing and hiding categories, with the first shown at the start; "Add budget" as the only main action once the budgets are loaded, and not while loading or after a failure. Extend `src/navigation/NavigationBar.test.tsx` with the "Budget" button as the last one in every form of the bar
- [X] T026 [US1] Write failing tests in `src/App.test.tsx`: opening the Budget page marks its button and moves focus to the page; adding a budget updates the list, shows its categories, returns focus to "Add budget", and shows a notification with its name in the normal text color; a refusal keeps every value (depends on T019)
- [X] T027 [US1] Add helpers for the Budget page and form to `tests/e2e/support/screen.ts`. Write failing end-to-end tests in the new `tests/e2e/budgets.e2e.ts`: the independent test above with a restart, without any account; each preset; own dates with "13 days"; and an empty form and one with an end before the start, which are refused with every message and change nothing; and "Add budget" stays visible while a list that is longer than the window scrolls to its end. Change what expects three page buttons in `tests/e2e/navigation.e2e.ts` and the tab order in `tests/e2e/accessibility.e2e.ts`

### Implementation for User Story 1

- [X] T028 [US1] Write the form's values, their rules, and the preview in `src-tauri/src/budgets/validation.rs`, following `Budget.name`, `Budget.start_date`, `Budget.end_date`, `Budget.expected_income_centavos`, `Planned expense.category`, and `Planned expense.amount_centavos` as defined in data-model.md, with the shared rules from T011 and T012 (depends on T020)
- [X] T029 [US1] Save a budget with its planned expenses in one transaction in `src-tauri/src/budgets/repository.rs`, and add `create_budget` and `preview_budget` to `src-tauri/src/commands.rs` and `src-tauri/src/lib.rs`. See all Rust tests pass (depends on T021, T022, T028)
- [X] T030 [P] [US1] Add both commands to `src/api/commands.ts`, and their default answers to `src/api/mock-commands.ts` (depends on T019)
- [X] T031 [P] [US1] Move the native field out of `src/components/DateTimeField.tsx` into the new `src/components/DateField.tsx`. Allow four choices in `src/components/ChoiceSwitch.tsx`, and write dates and ranges in `src/format/date-time.ts` (depends on T023)
- [X] T032 [US1] Keep messages for a field in a row, and compare lists of values, in `src/components/use-form.ts`. All existing form tests must pass unchanged (depends on T024)
- [X] T033 [US1] Build `src/budgets/PlannedExpenseFields.tsx`, `src/budgets/BudgetForm.tsx`, and `src/budgets/BudgetFormDialog.tsx` from the shared `TextField`, `ChoiceSwitch`, `DateField`, `AmountField`, `SelectField`, and `Form` (depends on T030, T031, T032)
- [X] T034 [US1] Build `src/budgets/BudgetPage.tsx` and `src/budgets/BudgetRow.tsx` with the shared `OverviewSection` and `ListRow`, in which only the list scrolls, `src/budgets/BudgetTotals.tsx` and `src/budgets/CategoryProgress.tsx` with only the lines for what is spent and received, and `src/budgets/describe-budget.ts` for dates and days in words. Show "Add budget" only when the budgets are loaded (depends on T025, T031)
- [X] T035 [US1] Add the page "Budget" to `src/navigation/pages.ts` and its button with an icon to `src/navigation/NavigationBar.tsx` (depends on T025)
- [X] T036 [US1] Show the page and the form for a new budget, save it, and confirm it in `src/App.tsx`, with the existing `finishChange` (depends on T026, T033, T034, T035)
- [X] T037 [US1] Run all checks, including `tests/e2e/budgets.e2e.ts`, and fix what fails (depends on T027, T029, T036)

**Checkpoint**: A budget can be planned and is listed with what is spent and received. What is left or over, the bars, and the status follow in Story 2

---

## Phase 4: User Story 2 - See How a Budget Is Going (Priority: P2)

**Goal**: The Budget page shows what is spent, left, remaining, and received, and which budgets are current.

**Independent Test**: With a current budget of ₱3,000.00 for Food, log an expense of ₱1,200.00 for Food within its dates, and confirm that the budget shows ₱1,200.00 spent and ₱1,800.00 left, and that deleting the expense restores ₱3,000.00.

### Tests for User Story 2

> Write these first and see them fail

- [X] T038 [P] [US2] Extend `src-tauri/tests/budget_progress.rs` with 1,000 random changes to entries, transfers, balance adjustments, and overlapping budgets. After each and after a restart, compare every amount, the order, and the categories of FR-028 with a separate calculation (SC-003). Budgets change straight in the database until Story 4. Since the foundation already calculates everything, it may pass at once
- [X] T039 [P] [US2] Write failing tests in the new `src/components/UsageBar.test.tsx`: empty, half, full, and above; red only above; and nothing for screen readers. Add the bar's colors against its track to the contrast checks in `src/theme.test.ts`
- [X] T040 [P] [US2] Write failing tests in the new `src/budgets/BudgetTotals.test.tsx` and `src/budgets/CategoryProgress.test.tsx`: every text of the UI contract; nothing spent, exactly the plan without red, and over it in words and in red; not planned only above zero; received above expected; income without green
- [X] T041 [P] [US2] Write failing tests in `src/budgets/BudgetPage.test.tsx`: the status of each budget in words, days left and "Last day" only for current ones, the order as given, and that shown categories stay shown when the list is updated and newly added ones are shown too
- [X] T042 [P] [US2] Write failing tests in `src/App.test.tsx` with a chosen clock: on a new day, opening a page and opening the budget form read everything again first; when that fails, the form does not open and the page shows the message with "Try again"; a form that is already open keeps its dates and presets; and on the same day nothing extra is read. After logging, editing, and deleting an entry, the Budget page has the new amounts
- [X] T043 [US2] Write failing end-to-end tests in `tests/e2e/budgets.e2e.ts`: the independent test above; Story 2 scenarios 4, 5, 6, 8, 9, and 10; and that a transfer and a changed balance do nothing

### Implementation for User Story 2

- [X] T044 [US2] Build `src/components/UsageBar.tsx` with colors from `src/theme.css` (depends on T039)
- [X] T045 [US2] Add what remains or is left, by how much it is over, what was not planned, and the bars to `src/budgets/BudgetTotals.tsx` and `src/budgets/CategoryProgress.tsx`, with `Budget.expected_income_centavos` and `Planned expense.amount_centavos` (data-model.md) shown only as the "of" part of each amount (depends on T040, T044)
- [X] T046 [US2] Add the status and days left to `src/budgets/BudgetRow.tsx` with `src/budgets/describe-budget.ts` (depends on T041, T045)
- [X] T047 [US2] Compare `today` of the overview with the computer's date in `src/entries/use-overview.ts`, and read again where `src/App.tsx` opens a page or the budget form. If that fails, do not open the form (depends on T042)
- [X] T048 [US2] Run all checks, including `tests/e2e/budgets.e2e.ts`, and fix what fails (depends on T038, T043, T046, T047)

**Checkpoint**: Stories 1 and 2 work together: a plan, and how it is going

---

## Phase 5: User Story 3 - See the Budget on the Home Page (Priority: P3)

**Goal**: The home page shows the current budget with 70% of the width, beside "Recently added" with 30%.

**Independent Test**: With a current budget and some entries, open the home page in a window of 1000 by 760 pixels, and confirm that the budget overview takes 70% of the row and "Recently added" 30%, side by side.

### Tests for User Story 3

> Write these first and see them fail

- [X] T049 [P] [US3] Write failing tests in the new `src/budgets/BudgetOverview.test.tsx`: the first budget when it is current, with everything that FR-028 lists and its categories in the given order; the same message and button when there are no budgets and when none is current; no total planned, and nothing that changes a budget; the name shortened to one line, with all of it for screen readers
- [X] T050 [P] [US3] Write failing tests in `src/home/HomePage.test.tsx`: the overview comes before "Recently added"; while loading and after a failure only "Recently added" is there, with one "Try again"; focus is kept when the overview appears. Change what expects the list to be alone in its row
- [X] T051 [US3] Write failing tests in `src/App.test.tsx`: "See all" and "Go to Budget" open the Budget page with focus on it, and the overview is up to date after an expense is logged, edited, and deleted
- [X] T052 [US3] Write failing end-to-end tests in `tests/e2e/home-page.e2e.ts`: 70% and 30% within 1 percentage point and equally high in a window of 1000 by 760, with the full bar and with the strip; one above the other just below a page area of 720 pixels; the budget that ends first is shown, and with the same end the one that starts later; complete names and amounts in the narrow column; the Total Balance has the largest text, also in `tests/e2e/accessibility.e2e.ts`

### Implementation for User Story 3

- [X] T053 [US3] Build `src/budgets/BudgetOverview.tsx` from `src/budgets/BudgetTotals.tsx` and `src/budgets/CategoryProgress.tsx` (depends on T049)
- [X] T054 [US3] Let `src/components/ListRow.tsx` and `src/entries/EntryRow.tsx` arrange themselves by the width of their list, with less space at the sides of `src/entries/OverviewSection.tsx` in a narrow column. In a wide list, nothing may look different (depends on T052)
- [X] T055 [US3] Name the width of 720 pixels in `src/theme.css`, and put both parts into one grid in `src/home/HomePage.tsx`, in which "Recently added" stays the same element while everything loads (depends on T050, T053, T054)
- [X] T056 [US3] Open the Budget page from the overview in `src/App.tsx` (depends on T051, T055)
- [X] T057 [US3] Run all checks, including `tests/e2e/home-page.e2e.ts`, and fix what fails (depends on T056)

**Checkpoint**: The home page shows how the current budget is going

---

## Phase 6: User Story 4 - Correct, Copy, or Delete a Budget (Priority: P4)

**Goal**: Users can edit, copy, and delete a budget on the Budget page.

**Independent Test**: Edit the dates and one planned amount of a budget and confirm that what is spent and left follows, then delete it and confirm that every entry and balance is unchanged.

### Tests for User Story 4

> Write these first and see them fail

- [X] T058 [P] [US4] Add `update_budget` and `delete_budget` to `src-tauri/tests/common/mod.rs`. Write failing integration tests in `src-tauri/tests/budgets.rs`: every value can change, including planned expenses that are added, removed, and swapped; new dates count exactly the new entries; a refused edit and one that cannot be stored change nothing; deleting removes the budget with its planned expenses only; an ID that is gone gives `notFound`, also when another window deleted it; a copy saved with `create_budget` leaves the original as it was; no entry, account, or balance changes. Write failing checks of both commands in `src/api/commands.test.ts`
- [X] T059 [US4] Extend `src-tauri/tests/interruption.rs` with a failing test that edits a budget and all of its planned expenses and is stopped at different moments: everything is new or everything is old. In `src-tauri/tests/budget_progress.rs`, let the random changes edit and delete budgets through the commands (depends on T058)
- [X] T060 [P] [US4] Write failing tests for "Copy" between "Edit" and "Delete" in `src/components/RowActions.test.tsx`, with its icon, tooltip, and accessible name, and that lists without it look the same. Write failing tests in the new `src/budgets/DeleteBudgetDialog.test.tsx`: the question with the name and dates but no number of days, both buttons, and a failure
- [X] T061 [P] [US4] Write failing tests in `src/budgets/BudgetForm.test.tsx` and `src/budgets/BudgetFormDialog.test.tsx` for a saved budget and for a copy: titles, starting values, the marked preset, empty dates when there is no next range, the button to save, and a question before discarding only after a change
- [X] T062 [US4] Write failing tests in `src/App.test.tsx`: editing, copying, and deleting update both pages and are confirmed with the name; a copy uses `create_budget` and shows its categories; focus returns to the pressed button, or to the list after deleting; a budget that is gone gives its message and updates the list
- [X] T063 [US4] Write failing end-to-end tests in `tests/e2e/budgets.e2e.ts`: the independent test above, a copy of a month and of 10 days, and cancelling an edit

### Implementation for User Story 4

- [X] T064 [US4] Replace a budget and its planned expenses in one transaction, and delete one, in `src-tauri/src/budgets/repository.rs`. Values follow the same rules as in T028, and `Planned expense.budget_id` keeps pointing to the edited budget as defined in data-model.md. Add both commands to `src-tauri/src/commands.rs` and `src-tauri/src/lib.rs`. See all Rust tests pass (depends on T058, T059)
- [X] T065 [P] [US4] Add both commands to `src/api/commands.ts`, and their default answers to `src/api/mock-commands.ts` (depends on T058)
- [X] T066 [P] [US4] Add "Copy" with its icon to `src/components/RowActions.tsx` (depends on T060)
- [X] T067 [P] [US4] Start `src/budgets/BudgetForm.tsx` and `src/budgets/BudgetFormDialog.tsx` from a saved budget or a copy, and build `src/budgets/DeleteBudgetDialog.tsx` with the shared `DeleteDialog` (depends on T060, T061)
- [X] T068 [US4] Offer the three actions in `src/budgets/BudgetRow.tsx` and `src/budgets/BudgetPage.tsx` (depends on T066)
- [X] T069 [US4] Open, save, and confirm all three in `src/App.tsx` (depends on T062, T065, T067, T068)
- [X] T070 [US4] Run all checks, including `tests/e2e/budgets.e2e.ts`, and fix what fails (depends on T063, T064, T069)

**Checkpoint**: All four stories work

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Checks that span every story. Any bug found gets a failing test before its fix

- [X] T071 [P] Extend `tests/e2e/responsive.e2e.ts` at the existing sizes and at both sides of a page area of 720 pixels, with the longest name, the largest amounts, and nine categories: both pages, the form with every error, the three actions with their tooltips, the delete question, and the notification. In the narrow column, also the largest balance adjustment, a transfer between the longest names, and a long note. Nothing scrolls sideways, is clipped, or overlaps
- [X] T072 [P] Extend `tests/e2e/accessibility.e2e.ts`: WCAG 2.1 AA for the Budget page with and without budgets, an overspent budget, the form with errors, the delete question, and the home page in one and two columns; headings in the right order; and steps 2 to 7, 14, and 15 of the quickstart with only the keyboard
- [X] T073 [P] Extend `src-tauri/tests/large_history.rs` with 100 budgets that each cover every entry and plan all nine categories: every kind of change, including those to budgets, and reading everything again stay within 1 second. In `tests/e2e/large-history.e2e.ts`, time the same on screen, the start with and without budgets, and the days and totals in the form, with the limits of SC-006 for an optimized build
- [X] T074 [P] Extend `tests/e2e/upgrade.e2e.ts`: opening data from before this feature shows every entry and balance as before, and no budgets
- [X] T075 [P] Describe budgets in `README.md` and under "New" in `CHANGELOG.md`, and check that what "Before you update" says there still holds
- [X] T076 [P] Point here from what no longer holds in `specs/002-home-page/spec.md`, `specs/002-home-page/contracts/ui.md`, `specs/003-manage-accounts/spec.md`, `specs/003-manage-accounts/data-model.md`, `specs/003-manage-accounts/contracts/ui.md`, and `specs/003-manage-accounts/contracts/tauri-commands.md`
- [X] T077 Compare screenshots of the home page, the Budget page, an overspent budget, the form with errors, the delete question, and the notification, at 1000 by 760 and 360 by 640 pixels, against every row under "Design rules" in `specs/005-plan-budgets/contracts/ui.md` and every rule in `Designs/design.md`, and fix each difference (depends on T071, T072)
- [X] T078 Review all changed code against every principle in `.specify/memory/constitution.md`, and fix or document each exception (depends on T077)
- [X] T079 Run all checks one last time, then every scenario, the time limits with an optimized build, and "Existing data" in `specs/005-plan-budgets/quickstart.md`. Hearing it with a screen reader may need a person (depends on T071 to T078)
- [ ] T080 After pushing with the owner's approval, confirm that `.github/workflows/ci.yml` passes on Windows, macOS, and Linux (depends on T079)
- [ ] T081 Ask the project owner to arrange the check with at least 10 people who have not used the feature, telling them only what to achieve (SC-001, SC-002), and record the result in `specs/005-plan-budgets/usability-results.md`. This needs real people and cannot be automated

---

## Phase 8: Date Range Dropdown

**Purpose**: The owner's change of FR-003 and FR-004 after the first version. Earlier tasks describe that version, with calendar periods in a
`ChoiceSwitch`.

- [X] T082 Test and write presets that start today, and copies of months and years from any day on, in `src-tauri/src/budgets/date_range.rs`
- [X] T083 Test and write the dropdown with "Custom range" in `src/budgets/BudgetForm.tsx`, let `src/components/SelectField.tsx` do without a placeholder, and take the four choices out of `src/components/ChoiceSwitch.tsx` again (depends on T082)
- [X] T084 Adapt the end-to-end tests and the documents of this feature, and run all checks (depends on T083)

## Dependencies & Execution Order

### Phase Dependencies

```text
Setup → Foundational → US1 → US2 → US3 → US4 → Polish
```

- **Foundational**: Blocks every story, and must not change what users see.
- **Polish**: Needs all four stories.

### User Story Dependencies

- **US1**: Needs only the foundation.
- **US2**: Needs the Budget page from US1. Its amounts are already calculated by the foundation.
- **US3**: Needs the totals and categories from US2, and the Budget page from US1 to go to.
- **US4**: Needs the form and page from US1. It does not need US2 or US3, except that its tests also look at spent amounts and the home page.

The stories edit some of the same files, above all `src/App.tsx`, `src/App.test.tsx`, and `tests/e2e/budgets.e2e.ts`, so take them in order.

### Within Each User Story

- Tests are written and seen to fail before the code.
- Fixtures first, then Rust, then the frontend. In the frontend: types and commands, shared components, the form or page, then `src/App.tsx`.

## Parallel Examples

```text
Foundation:    T004, T005, T006, T007; then T011, T012, and T014 beside T010 and T013
User Story 1:  T019, T023, T024, T025; then T030 and T031 beside T028
User Story 2:  T038, T039, T040, T041, T042
User Story 3:  T049, T050
User Story 4:  T058, T060, T061; then T065, T066, and T067 beside T064
Polish:        T071 to T076 (write together, run end-to-end tests one at a time)
```

## Implementation Strategy

### MVP First

1. Finish Setup and Foundational.
2. Finish User Story 1, then stop and try it with a separate data folder. A budget can be planned and is still there after a restart.

This shows whether the form and page are right. Do not release it alone: until User Story 2, a budget does not show what is left or that it is over, and until
User Story 4, a mistake in one cannot be corrected.

### Incremental Delivery

Build one story at a time. At each checkpoint, run all checks and confirm that earlier stories still work. Release after the fourth story and
the final checks, together with accounts and balance adjustments (003 and 004), so that users change their database only once.

## Notes

- Commit after each task or small group, when the owner has agreed to commits.
- Try the app only with a separate `POCKET_DATA_DIR` until the feature is released, never with real entries.
- The two agreed exceptions to `Designs/design.md` from 003 still apply. There are no new ones.
- Names and amounts of budgets must never be written to logs.
