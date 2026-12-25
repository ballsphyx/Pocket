# Tasks: Track Loans

**Input**: Design documents from `/specs/006-track-loans/`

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
- "All checks" means every command under "Automated checks" in `specs/006-track-loans/quickstart.md`
- Exact texts and behavior come from `specs/006-track-loans/contracts/ui.md`, exact types and error messages from `specs/006-track-loans/contracts/tauri-commands.md`, and every look from `Designs/design.md`
- A field written as `Loan.name`, `Entry.loan_id`, or `Planned expense.loan_id` is defined under that name in `specs/006-track-loans/data-model.md`. What is calculated from them is under "Calculated from a loan and its payments" there
- Tests that depend on today's date choose it themselves in unit tests. Integration and end-to-end tests work out their dates from the real one, so that they pass on every day of the year
- End-to-end tests open real windows. Close each window before opening the next, and never run two at once

## Phase 1: Setup

**Purpose**: A known good starting point. There is nothing to install.

- [X] T001 Run all checks from `specs/006-track-loans/quickstart.md` before changing any code. Note the results, so that later failures can be told apart
- [X] T002 Ask the project owner to agree to commits, then commit the documents in `specs/006-track-loans/` together with `Designs/design.md` and `.specify/memory/constitution.md` (version 1.12.0). The message says why the rules changed, as the constitution requires. Without agreement, leave them uncommitted and go on (depends on T001). **Result**: The owner chose no commits, so everything stays uncommitted
- [X] T003 Add the empty module `src-tauri/src/loans/mod.rs` with `model.rs`, `schedule.rs`, `validation.rs`, and `repository.rs` beside it, and list it in `src-tauri/src/lib.rs` (depends on T001)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The database, balances, and lists know loans and the money that moves for them, and the overview contains every loan. Nothing in the app can make one yet, so users see no difference.

**⚠️ CRITICAL**: No story can start until this phase is complete

### Tests for the foundation

> Write these first and see them fail

- [X] T004 [P] Extend `src-tauri/tests/migration.rs` with failing tests on databases made by hand with the SQL of migration steps 1 to 4 and `user_version` 4. With none, one, and 10,000 rows of income, expenses, transfers, and balance adjustments, and with budgets: every value, ID, balance, and budget stays the same (SC-008), there are no loans, and the ID of a deleted entry is not used again. When the step fails, such as because a table `loans` already exists, every command that uses the database returns `storage`, nothing has changed, and it works once the cause is gone. Stopping a second process at different moments during the step leaves every row unchanged. Databases from steps 1 to 3 still end up as before, and one from a newer version is still refused
- [X] T005 [P] Extend `src-tauri/tests/database.rs` with failing checks that the tables accept the lowest and highest values, and refuse each value that breaks a rule that data-model.md defines for `Loan.kind`, `Loan.amount_centavos`, `Loan.account_id`, `Loan.loan_date`, `Loan.payment_count`, `Loan.paid_before_count`, `Loan.next_due_date`, `Loan.payment_interval`, `Entry.loan_id`, `Planned expense.budget_id`, `Planned expense.loan_id` (the same one twice), or `Planned expense.amount_centavos`; a second `borrowing` or `lending` for one loan; and an entry of each loan type with a category, note, or second account. Deleting a loan deletes its entries, and its ID is not used again
- [X] T006 [P] Write failing unit tests in `src-tauri/src/loans/schedule.rs`: for every start day from January 1, 2024 to December 31, 2028 and each interval, due dates are in order and counted from the start day and not from the one before (SC-004), such as January 31, February 28, March 31, and February 29 with "Yearly"; an installment loan starts on its next due date and a borrowed one an interval after its date; payments already made leave fewer due dates; no due dates after December 31, 9999, and no panic for any input. For the amounts: ₱1,000.00 in 3 payments; the same after each of its payments is deleted, as in Edge Cases of the spec; and 20,000 random series of payments and deletions, in which paid and unpaid amounts always add up to the total and none is below ₱0.01
- [X] T007 [P] Add `tests/fixtures/loan.json` and `tests/fixtures/loan-entry.json`, `loanId` to every entry in `tests/fixtures/`, loans and an empty `openLoan` to `tests/fixtures/overview.json`, and the new fields to `tests/fixtures/validation-error.json`. Write failing shared-example tests for them in `src-tauri/src/loans/model.rs`, `src-tauri/src/entries/model.rs`, `src-tauri/src/entries/repository.rs`, and `src-tauri/src/error.rs`. Check the same files in `src/api/commands.test.ts`, and see `npm run typecheck` fail
- [X] T008 Write failing unit tests in `src-tauri/src/loans/model.rs`: total, paid, left, paid count, next due date and its amount for each kind, with and without a schedule, and with payments already made; the largest bill with 3,650 payments, exact; the status on the day before, on, and after a due date; the order of FR-031 with every tie; what deleting it does to each account; and the label in a budget, also when several loans have the same one, with different or the same totals and dates, or a name ends in "s" (depends on T007)
- [X] T009 Write failing unit tests in `src-tauri/src/entries/model.rs` for what each of the four new types does to a balance, and in `src-tauri/src/accounts/model.rs` for every message of an account in use from the contract, with loans, loan payments, and other uses, alone and together (depends on T007)
- [X] T010 Add helpers to `src-tauri/tests/common/mod.rs` that add a loan and its entries straight to the database. With them, write failing integration tests in the new `src-tauri/tests/loan_payments.rs` through `get_overview`: every balance and the Total Balance with all eight types, also at exactly ₱25,000,000,000,000.00 above and below zero; the entries of loans are in both lists in the right order and limits, and those of an earlier loan are not; every loan has the right amounts and status; `update_entry` and `delete_entry` refuse an entry of a loan with `inUse`; an account that a loan or payment uses cannot be deleted, also when the loan changed no balance; everything is the same after a restart; no name or amount is written to the output (FR-046). Raise the largest balances in `src/format/peso.test.ts` to the same amount (depends on T007)
- [X] T011 [P] Write failing tests in `src/entries/EntryRow.test.tsx` and `src/entries/EntryList.test.tsx` for the four new types: their words, the loan's name, the account, the amount with its sign, and the date without a time; neutral colors; and no actions

### Implementation of the foundation

- [X] T012 Add migration step 5 to `src-tauri/src/database.rs` as tried in `specs/006-track-loans/research.md` section 2. Give the tables the rules that data-model.md defines for `Loan.id`, `Loan.kind`, `Loan.name`, `Loan.amount_centavos`, `Loan.account_id`, `Loan.loan_date`, `Loan.payment_count`, `Loan.paid_before_count`, `Loan.next_due_date`, `Loan.payment_interval`, `Entry.loan_id`, `Planned expense.budget_id`, `Planned expense.loan_id`, `Planned expense.deleted_loan_label`, and `Planned expense.amount_centavos`. Do not change steps 1 to 4 (depends on T004, T005)
- [X] T013 [P] Move reading and writing dates, with their tests, from `src-tauri/src/budgets/validation.rs`, `src-tauri/src/budgets/date_range.rs`, and `src-tauri/src/budgets/repository.rs` to the new `src-tauri/src/dates.rs`, and list it in `src-tauri/src/lib.rs`. Existing tests must pass unchanged
- [X] T014 [P] Move the limit of what an account can spend, with its messages and tests, from `src-tauri/src/entries/validation.rs` to the new `src-tauri/src/accounts/spending.rs`. Existing tests must pass unchanged
- [X] T015 [P] Add the new fields to `src-tauri/src/error.rs` (depends on T007)
- [X] T016 Write due dates and the amount of each payment in `src-tauri/src/loans/schedule.rs` as in `specs/006-track-loans/research.md` sections 4 and 5, without a panic for any date (depends on T006)
- [X] T017 Write the loan, its calculated amounts, status, label, and order in `src-tauri/src/loans/model.rs` (depends on T008, T016)
- [X] T018 Add the four types and `Entry.loan_id` (data-model.md) to `src-tauri/src/entries/model.rs`, and read and write them in `src-tauri/src/entries/repository.rs`. Refuse them in `src-tauri/src/entries/validation.rs` and when deleting. Check every query that names types (depends on T009, T012, T014)
- [X] T019 Count them in balances and in what uses an account in `src-tauri/src/accounts/repository.rs` and `src-tauri/src/accounts/model.rs`, together with every `Loan.account_id` as defined in data-model.md (depends on T009, T018)
- [X] T020 Read loans with the sums of their payments in `src-tauri/src/loans/repository.rs`, and add them to the overview in `src-tauri/src/entries/repository.rs`, in its one transaction. See all Rust tests pass (depends on T010, T013, T015, T017, T019)
- [X] T021 Add the types of the contract for loans, their entries, their details, and the overview to `src/api/types.ts`, but not yet those for budgets (T069), and an example loan to the default overview in `src/test-helpers.ts`. Change other tests only where `npm run typecheck` needs it (depends on T007)
- [X] T022 Show the four types in `src/entries/EntryRow.tsx`, `src/entries/EntryList.tsx`, and `src/entries/describe-entry.ts`, with the loan's name from the overview, also where `src/home/HomePage.tsx` and `src/entries/IncomeExpensePage.tsx` list them (depends on T011, T021)
- [X] T023 Run all checks and fix what fails, starting from the results noted for `specs/006-track-loans/quickstart.md` in T001 (depends on T020, T022)

**Checkpoint**: All checks pass. The app looks the same as before, and a loan added by hand is in the overview with the right amounts

---

## Phase 3: User Story 1 - Keep Track of an Installment Loan (Priority: P1) 🎯 MVP

**Goal**: Users can open the Loans page, add an installment loan, and record its payments.

**Independent Test**: Add an installment loan, record one payment from an account, and confirm that the due date, what is paid, and the total in the list and the balance of the account are right, also after a restart.

### Tests for User Story 1

> Write these first and see them fail

- [X] T024 [P] [US1] Add `tests/fixtures/loan-input.json`, `tests/fixtures/loan-preview.json`, and `tests/fixtures/payment-input.json`. Write failing checks of them in `src-tauri/src/loans/validation.rs` and, for `create_loan`, `preview_loan`, and `create_payment`, in `src/api/commands.test.ts`
- [X] T025 [US1] Write failing unit tests in `src-tauri/src/loans/validation.rs` for every rule and message of the validation table in data-model.md that an installment loan or a scheduled payment has: the lowest and highest values; numbers that are missing, not whole, or too high; payments already made up to one less than the total, and only checked when that is valid; dates that are missing, half filled, not real, too early, or too late, and a last due date after 9999; a next due date in the past is accepted; fields of other kinds are ignored; all errors at once in the order of the form; an account that has less than the payment. For the preview: total and amount of each payment, nothing that cannot be calculated yet, and the same result as after saving (depends on T024)
- [X] T026 [US1] Add `create_loan`, `preview_loan`, and `create_payment` to `src-tauri/tests/common/mod.rs`. Write failing integration tests in the new `src-tauri/tests/loans.rs` and in `src-tauri/tests/loan_payments.rs`: a new installment loan is returned and listed with everything that was entered, also after a restart, and changes no balance; two with the same name are both kept; it works without any account; a payment has exactly the amount that is due, lowers its account, and moves the next due date; several overdue payments are covered in order; the last payment makes the loan paid, and another one is refused; a payment is refused when the account has less, when what is left is no longer what was shown, also from two windows at once, and when the loan is gone; a refused change and one that cannot be stored change nothing (SC-006); the preview works without a database (depends on T024)
- [X] T027 [US1] Extend `src-tauri/tests/interruption.rs` with a failing test that records payments and is stopped at different moments: the payment and the balance are both saved, or neither (FR-039) (depends on T026)
- [X] T028 [P] [US1] Write a failing test in `src/components/TextField.test.tsx` for a field that asks for a number keyboard, and write failing tests in the new `src/loans/LoanForm.test.tsx` and `src/loans/LoanFormDialog.test.tsx`: the fields, hints, and starting values of an installment loan; the total and the amount of each payment from the preview, with a late answer to an older request ignored; each message beside its own field, when it goes away, and focus on the first one; what is sent, with the day on which the form was opened, and only once when Save is pressed repeatedly; and the question before discarding, which does not appear after a value is changed back
- [X] T029 [P] [US1] Write failing tests in the new `src/loans/PaymentForm.test.tsx` and `src/loans/PaymentFormDialog.test.tsx` for a scheduled loan: which payment it is, its amount and due date without a field, the account chosen when there is only one, today as the date, each message, what is sent, and "Go to Accounts" instead of the fields when there are no accounts
- [X] T030 [P] [US1] Write failing tests in the new `src/loans/LoansPage.test.tsx` and `src/loans/LoanRow.test.tsx` for loading, failure, no loans, and a list in the given order with every text of the UI contract for an installment loan, also overdue without red, and paid without a button for a payment; "Add loan" as the only main action once the loans are loaded, and not while loading or after a failure. Extend `src/navigation/NavigationBar.test.tsx` with the "Loans" button as the last one in every form of the bar
- [X] T031 [US1] Write failing tests in `src/App.test.tsx`: opening the Loans page marks its button and moves focus to the page; adding a loan and recording a payment update every page, return focus to the pressed button, and show a notification with only what happened and the loan's name; a refusal keeps every value; a loan that changed or is gone gives its message and updates the list; opening either form on a new day reads everything again first; and "Go to Accounts" in the payment form closes it and opens the Accounts page (depends on T024)
- [X] T032 [US1] Add helpers for the Loans page and both forms to `tests/e2e/support/screen.ts`. Write failing end-to-end tests in the new `tests/e2e/loans.e2e.ts`: the independent test above with a restart; Story 1 scenarios 6 to 8; and that "Add loan" stays visible while a long list scrolls. Change what expects four page buttons in `tests/e2e/navigation.e2e.ts` and the tab order in `tests/e2e/accessibility.e2e.ts`

### Implementation for User Story 1

- [X] T033 [US1] Write the values, rules, and preview of an installment loan and of a scheduled payment in `src-tauri/src/loans/validation.rs`, following `Loan.kind`, `Loan.name`, `Loan.amount_centavos`, `Loan.payment_count`, `Loan.paid_before_count`, `Loan.next_due_date`, and `Loan.payment_interval` as defined in data-model.md, with the shared rules from T013 and T014 (depends on T025)
- [X] T034 [US1] Save a loan, and a payment that is checked against what is left at that moment, each in one transaction in `src-tauri/src/loans/repository.rs`. Add `create_loan`, `preview_loan`, and `create_payment` to `src-tauri/src/commands.rs` and `src-tauri/src/lib.rs`. See all Rust tests pass (depends on T026, T027, T033)
- [X] T035 [P] [US1] Add the three commands to `src/api/commands.ts`, and their default answers to `src/api/mock-commands.ts` (depends on T024)
- [X] T036 [US1] Let `src/components/TextField.tsx` ask for a number keyboard. Build `src/loans/use-loan-preview.ts`, `src/loans/LoanForm.tsx`, and `src/loans/LoanFormDialog.tsx` for an installment loan from the shared `TextField`, `AmountField`, `DateField`, `SelectField`, and `Form` (depends on T028, T035)
- [X] T037 [US1] Build `src/loans/PaymentForm.tsx` and `src/loans/PaymentFormDialog.tsx` for a scheduled loan (depends on T029, T035)
- [X] T038 [US1] Build `src/loans/LoansPage.tsx` and `src/loans/LoanRow.tsx` with the shared `OverviewSection` and `ListRow`, in which only the list scrolls, and `src/loans/describe-loan.ts` for kinds, due dates, and what is paid in words (depends on T030)
- [X] T039 [US1] Add the page "Loans" to `src/navigation/pages.ts` and its button with an icon to `src/navigation/NavigationBar.tsx` (depends on T030)
- [X] T040 [US1] Show the page and both forms, save, confirm, and open the Accounts page from the payment form in `src/App.tsx`, with the existing `finishChange` (depends on T031, T036, T037, T038, T039)
- [X] T041 [US1] Run all checks, including `tests/e2e/loans.e2e.ts`, and fix what fails (depends on T032, T034, T040)

**Checkpoint**: An installment loan can be added and paid. Its list of due dates follows in Story 4, and corrections in Story 5

---

## Phase 4: User Story 2 - Borrow from and Lend to People (Priority: P2)

**Goal**: Users can record money that they borrowed or lent, and pay it back in any amounts or by a schedule.

**Independent Test**: Borrow into one account and lend from another, record both as paid, and confirm both balances after each step.

### Tests for User Story 2

> Write these first and see them fail

- [X] T042 [US2] Write failing unit tests in `src-tauri/src/loans/validation.rs` for both kinds of personal loans: every remaining rule and message of the validation table in data-model.md; a date of today, earlier, and in the future, also when the form was opened before midnight, and with an `openedOn` that is not a real date or is after today; an amount below ₱0.01 for each payment; a schedule is ignored for a lent loan; lending dated today needs enough money and lending dated earlier does not; a payment without a schedule from ₱0.01 to exactly what is left and one centavo more; a payment dated before the loan; and money that comes in has no limit
- [X] T043 [US2] Write failing integration tests in `src-tauri/tests/loans.rs` and `src-tauri/tests/loan_payments.rs`: borrowing and lending dated today change the balance and are in both lists, and those dated earlier do neither; a payment changes a balance whatever its date is; several payments of any amount until nothing is left; a borrowed loan with a schedule in 3 uneven payments; money of a loan is not income or an expense; the example of Story 2 with every balance; a refused change changes nothing (SC-006) (depends on T042)
- [X] T044 [US2] In `src-tauri/tests/loan_payments.rs`, write a test with 1,000 random changes to loans, payments, entries, transfers, and balance adjustments. After each and after a restart, compare every balance, the Total Balance, what is paid and left, and the sum of what the lists show for each account with a separate calculation (SC-003). Extend `src-tauri/tests/interruption.rs` with a failing test that borrows and lends and is stopped at different moments (depends on T043)
- [X] T045 [P] [US2] Write failing tests in the new `src/components/ToggleSwitch.test.tsx`: on, off, by mouse and keyboard, solid white when on, and its role and name. Add its colors to the contrast checks in `src/theme.test.ts`. Write failing tests in `src/components/Dialog.test.tsx` for a control beside the title, with focus still starting in the content
- [X] T046 [P] [US2] Write failing tests in `src/loans/LoanForm.test.tsx` and `src/loans/LoanFormDialog.test.tsx`: the choices of FR-002; the fields and hints of each kind; the switch only for "I borrowed", what it shows and hides, and where focus stays; which values are kept and which messages go away when the kind changes (FR-007); the note about the balance for a loan from today, borrowed and lent, and for an earlier one, announced as soon as it changes, and none without a valid date; the amounts of uneven payments; and "Go to Accounts" for a personal loan without accounts
- [X] T047 [P] [US2] Write failing tests in `src/loans/PaymentForm.test.tsx`, `src/loans/PaymentFormDialog.test.tsx`, and `src/loans/LoanRow.test.tsx`: the empty amount field with what is left, the account of the loan as the start, the words for a lent loan, and the rows of borrowed and lent loans with and without due dates
- [X] T048 [US2] Write failing tests in `src/App.test.tsx`: borrowing, lending, and being paid back update every page; and "Go to Accounts" in the loan form closes it and opens the Accounts page (depends on T046, T047)
- [X] T049 [US2] Write failing end-to-end tests in `tests/e2e/loans.e2e.ts`: the independent test above, and Story 2 scenarios 3, 7, 8, 9, 10, and 11. Scenario 4 needs the details, so it is in T079

### Implementation for User Story 2

- [X] T050 [US2] Write the values and rules of personal loans and of payments without a schedule in `src-tauri/src/loans/validation.rs`, following `Loan.account_id`, `Loan.loan_date`, `Loan.amount_centavos`, and `Loan.payment_count` as defined in data-model.md (depends on T042)
- [X] T051 [US2] In `src-tauri/src/loans/repository.rs`, save borrowing and lending that is dated today together with its entry as in `specs/006-track-loans/research.md` section 6, and payments of any amount. See all Rust tests pass (depends on T043, T044, T050)
- [X] T052 [P] [US2] Build `src/components/ToggleSwitch.tsx`, and let `src/components/Dialog.tsx` and `src/components/FormDialog.tsx` show a control at the top right (depends on T045)
- [X] T053 [US2] Add the kinds, their fields, the switch, and the notes about the balance to `src/loans/LoanForm.tsx` and `src/loans/LoanFormDialog.tsx` with the shared `ChoiceSwitch` (depends on T046, T052)
- [X] T054 [P] [US2] Add the amount and the words for lent loans to `src/loans/PaymentForm.tsx`, `src/loans/PaymentFormDialog.tsx`, `src/loans/LoanRow.tsx`, and `src/loans/describe-loan.ts` (depends on T047)
- [X] T055 [US2] Open the Accounts page from the loan form too in `src/App.tsx` (depends on T048, T053, T054)
- [X] T056 [US2] Run all checks, including `tests/e2e/loans.e2e.ts`, and fix what fails (depends on T049, T051, T055)

**Checkpoint**: Stories 1 and 2 work together: every kind of loan can be added and paid

---

## Phase 5: User Story 3 - Plan Loans in a Budget (Priority: P3)

**Goal**: Budgets are filled in with what is due, can plan any loan that the user owes, and count its payments.

**Independent Test**: With a payment due on January 15, open the form for a budget for January and confirm that the loan is in it. Change the dates to February 1 to 10 and confirm that it is not, but can be chosen.

### Tests for User Story 3

> Write these first and see them fail

- [X] T057 [P] [US3] Add a loan, a deleted loan, `nextDueLoans`, and `dueNotPlanned` to `tests/fixtures/budget.json`, `dueLoans` to the presets and a loan to the budget in `tests/fixtures/overview.json`, and a loan to `tests/fixtures/budget-input.json`. Write failing checks of them in `src-tauri/src/budgets/model.rs`, `src-tauri/src/budgets/validation.rs`, `src-tauri/src/entries/repository.rs`, and, with `list_due_loans`, in `src/api/commands.test.ts`
- [X] T058 [US3] Write failing unit tests in `src-tauri/src/budgets/model.rs`: what is due in a range on, before, and after its first and last day, with several payments in it and with ones that are paid or overdue from before; spent and left of a loan; payments that are not planned; borrowing, lending, and being paid back change nothing; loans after the categories and by the order in which they were added; the categories of 005 FR-028 with loans; and what is due and not planned for a current, upcoming, and ended budget, but not for one that plans less than what is due (depends on T057)
- [X] T059 [US3] Write failing unit tests in `src-tauri/src/budgets/validation.rs`: a loan that is owed; one that is lent, paid, gone, or not a loan at all; one that is paid or deleted but already in the edited budget; the same one twice, each with the right `index`; only loans and no category; and more than nine planned expenses (depends on T057)
- [X] T060 [US3] Add `list_due_loans` to `src-tauri/tests/common/mod.rs`. Write failing integration tests in the new `src-tauri/tests/loans_in_budgets.rs`: for random loans and ranges, exactly the loans and amounts that are due (SC-005), the same for presets, copies, own ranges, and saved budgets; payments count on the day on which they were made in every budget that includes it, also when they were due in another one; planned loans are saved, replaced, and there after a restart; a budget that was saved before a loan was added does not change; no budget command changes a loan or balance. In `src-tauri/tests/budget_progress.rs`, add loans and payments to the random changes (depends on T057)
- [X] T061 [P] [US3] Write failing unit tests in the new `src/budgets/fill-due-loans.test.ts` for which rows follow the dates (FR-023): a new range replaces only rows that were filled in by themselves; a changed amount, another category, and a loan that the user chose stay; a removed or replaced loan does not come back; no loan is there twice; and every order of these changes
- [X] T062 [P] [US3] Write failing tests in `src/budgets/BudgetForm.test.tsx` and `src/budgets/BudgetFormDialog.test.tsx`: loans that are due are there when the form opens, and closing it then does not ask; each preset and an own range replace them, with a late answer ignored and saving waiting for the latest one; when they cannot be loaded, the message with "Try again", which works, and saving refused until then; more due than the highest amount, which is filled in exactly and refused with a message; loans in the dropdown with what is left and the next due date, after the categories; "Add category" while any category or loan is left; a copy as in FR-027, also one that starts with an empty row; a saved budget without filled-in loans, with a paid and a deleted loan that can stay; and the form that "Add to this budget" opens
- [X] T063 [P] [US3] Write failing tests in `src/budgets/BudgetPage.test.tsx` and `src/budgets/BudgetOverview.test.tsx`: loans with their labels among the planned expenses, and what is due and not planned with its button, in neutral colors, and gone when there is nothing
- [X] T064 [US3] Write failing tests in `src/App.test.tsx`: "Add to this budget" opens the form and saves with `update_budget`, after which the message is gone; and recording a payment updates the Budget and home pages (depends on T062, T063)
- [X] T065 [US3] Write failing end-to-end tests in `tests/e2e/budgets.e2e.ts`: the independent test above, and Story 3 scenarios 4 to 8

### Implementation for User Story 3

- [X] T066 [US3] Let a planned expense be for a category or a loan in `src-tauri/src/budgets/model.rs`, and work out what is due, spent, and not planned as in `specs/006-track-loans/research.md` sections 3 and 8. Add what is due to the presets in `src-tauri/src/budgets/date_range.rs` (depends on T058)
- [X] T067 [US3] Accept loans in `src-tauri/src/budgets/validation.rs`, following `Planned expense.loan_id` and `Planned expense.amount_centavos` as defined in data-model.md. Rules now depend on the saved loans and the edited budget, so check them inside the transaction in `src-tauri/src/budgets/repository.rs` (depends on T059, T066)
- [X] T068 [US3] Read and save planned loans, keep `Planned expense.deleted_loan_label` (data-model.md) when a budget is edited, and add payments to the sums per day in `src-tauri/src/budgets/repository.rs`. Pass the loans on in `src-tauri/src/entries/repository.rs`, and add `list_due_loans` to `src-tauri/src/commands.rs` and `src-tauri/src/lib.rs`. See all Rust tests pass (depends on T060, T067)
- [X] T069 [P] [US3] Add the command and the changed types for budgets to `src/api/commands.ts`, `src/api/types.ts`, and `src/api/mock-commands.ts` (depends on T057)
- [X] T070 [US3] Write which rows follow the dates in `src/budgets/fill-due-loans.ts`, and ask for what is due in an own range in the new `src/budgets/use-due-loans.ts` (depends on T061, T069)
- [X] T071 [US3] Add loans to `src/budgets/BudgetForm.tsx`, `src/budgets/BudgetFormDialog.tsx`, and `src/budgets/PlannedExpenseFields.tsx` (depends on T062, T070)
- [X] T072 [US3] Show the labels of loans and what is due and not planned in `src/budgets/BudgetRow.tsx`, `src/budgets/BudgetPage.tsx`, `src/budgets/BudgetOverview.tsx`, and `src/budgets/describe-budget.ts` (depends on T063, T069)
- [X] T073 [US3] Open the form from "Add to this budget" in `src/App.tsx` (depends on T064, T071, T072)
- [X] T074 [US3] Run all checks, including `tests/e2e/budgets.e2e.ts`, and fix what fails (depends on T065, T068, T073)

**Checkpoint**: Budgets plan loans and count their payments

---

## Phase 6: User Story 4 - See the Details and History of a Loan (Priority: P4)

**Goal**: Pressing a loan, or ">" in a notification, shows its due dates and history.

**Independent Test**: Open a loan with 12 payments of which 3 are paid, and confirm its 12 due dates, their amounts, what is paid and left, and the 3 payments in the history.

### Tests for User Story 4

> Write these first and see them fail

- [X] T075 [P] [US4] Add `tests/fixtures/loan-details.json`, with a failing shared-example test in `src-tauri/src/loans/model.rs`. Write failing integration tests in `src-tauri/tests/loans.rs` through `get_overview` with a loan ID: every due date with its number, amount, and status, also with payments already made and with an uneven loan; the history, latest first, with borrowing or lending only when it changed a balance; none for no ID and for one that is gone; and 3,650 due dates. Check the example and the new argument in `src/api/commands.test.ts`
- [X] T076 [P] [US4] Write failing tests in the new `src/loans/LoanDetailsView.test.tsx`, `src/loans/DueDateList.test.tsx`, and `src/loans/LoanHistory.test.tsx`: every text of the UI contract for each kind and status, with everything that was entered under its label; the 100 due dates that include the earliest unpaid one, with "Show earlier" and "Show more"; 100 of the history at first; a table with its columns; what did not change a balance; and "Record payment" as the only main action, not for a paid loan
- [X] T077 [P] [US4] Write failing tests in `src/components/Notification.test.tsx`: a button with its name and tooltip that can be pressed while everything else lets presses through; it is not a part of what is announced; it does not take focus; the notification still disappears after 5 seconds, and focus moves to the page if the button had it; and notifications without a button are as before
- [X] T078 [US4] Write failing tests in `src/loans/LoanRow.test.tsx` and `src/App.test.tsx`: the whole row opens the details, except for its buttons; focus moves to them, and back to the same loan, or to the list if it is gone; "Loans" in the navigation bar goes back to the list; a payment updates open details; ">" opens the loan from every page; and a failure to read shows the message with "Try again" (depends on T076, T077)
- [X] T079 [US4] Write failing end-to-end tests in `tests/e2e/loans.e2e.ts`: the independent test above; Story 2 scenario 4; Story 4 scenarios 3 to 5 and 7; and a loan with 3,650 payments of which 500 were already made

### Implementation for User Story 4

- [X] T080 [US4] Return the details of the loan that is asked for in `src-tauri/src/loans/model.rs`, `src-tauri/src/loans/repository.rs`, `src-tauri/src/entries/repository.rs`, and `src-tauri/src/commands.rs`, in the transaction of the overview. See all Rust tests pass (depends on T075)
- [X] T081 [US4] Ask for the open loan in `src/api/commands.ts` and `src/entries/use-overview.ts` (depends on T075)
- [X] T082 [P] [US4] Build `src/loans/LoanDetailsView.tsx`, `src/loans/DueDateList.tsx`, and `src/loans/LoanHistory.tsx` with the shared `UsageBar`, and more words in `src/loans/describe-loan.ts` (depends on T076)
- [X] T083 [P] [US4] Add the button to `src/components/Notification.tsx` (depends on T077)
- [X] T084 [US4] Open details from the whole row in `src/loans/LoanRow.tsx`, and show the list or the open loan in `src/loans/LoansPage.tsx` (depends on T078, T082)
- [X] T085 [US4] Keep which loan is open, move focus, and open it from notifications in `src/App.tsx` (depends on T081, T083, T084)
- [X] T086 [US4] Run all checks, including `tests/e2e/loans.e2e.ts`, and fix what fails (depends on T079, T080, T085)

**Checkpoint**: Every loan can be looked at in full

---

## Phase 7: User Story 5 - Correct or Delete a Loan (Priority: P5)

**Goal**: Users can edit and rename loans, and delete payments and loans, with every balance following.

**Independent Test**: Record a payment, delete it, and confirm that the loan and the balance are as before. Then delete the loan and confirm that every balance is as it was before the loan was added.

### Tests for User Story 5

> Write these first and see them fail

- [X] T087 [US5] Add `update_loan`, `rename_loan`, `delete_loan`, and `delete_payment` to `src-tauri/tests/common/mod.rs`. Write failing integration tests in `src-tauri/tests/loans.rs` and `src-tauri/tests/loan_payments.rs`: without payments, every value but the kind can change, and balances follow for each kind; the same date keeps whether the loan changed a balance, also on a later day, and another date decides it again; the limits of FR-019 for an edited lent loan; with payments, editing is refused and renaming works, also when another window recorded the payment; the new name is in every list; deleting each payment of an uneven loan, after which what is due follows Edge Cases of the spec; deleting a loan changes balances by exactly `undoneChanges`, also below zero; an ID that is gone gives `notFound`; payments already made are not payments; a refused change and one that cannot be stored change nothing. Write failing checks of the four commands in `src/api/commands.test.ts`
- [X] T088 [US5] Write failing integration tests in `src-tauri/tests/loans_in_budgets.rs`: a renamed loan has its new name in budgets; a deleted one keeps its planned amount and name, followed by "(deleted)", with nothing spent, also after the budget is edited, and is left out of a copy; and deleting a payment or loan changes what is spent (depends on T087)
- [X] T089 [US5] Extend `src-tauri/tests/interruption.rs` with a failing test that edits loans and deletes ones with many payments and planned amounts, and is stopped at different moments: everything is new or everything is old. In `src-tauri/tests/loan_payments.rs`, add the four commands to the random changes (depends on T087)
- [X] T090 [P] [US5] Write failing tests in `src/loans/LoanForm.test.tsx` and `src/loans/LoanFormDialog.test.tsx` for a saved loan: titles, starting values, no choice of the kind, the switch, each note about the balance in the UI contract for a loan that changed its balance and for one that did not, with the saved date, today, an earlier date, and one that is not valid, and only the name with the reason when there are payments
- [X] T091 [P] [US5] Write failing tests in the new `src/loans/DeleteLoanDialog.test.tsx` and `src/loans/DeletePaymentDialog.test.tsx`: the question with what is deleted, what happens to each account or that no balance changes, both buttons, and a failure. Write failing tests in `src/loans/LoanRow.test.tsx`, `src/loans/LoanDetailsView.test.tsx`, and `src/loans/LoanHistory.test.tsx` for "Edit" and "Delete", with their names for screen readers and tooltips, and no "Edit" for a payment
- [X] T092 [US5] Write failing tests in `src/App.test.tsx`: editing, renaming, and deleting from the list and from the details update every page and are confirmed with the name; focus returns to the pressed button, or to the list or history after deleting; after its loan is deleted, the details close; the notification has the ">" button after a payment is deleted, because the loan still exists, and none after a loan is deleted (FR-042); and a loan or payment that is gone gives its message and updates the page (depends on T090, T091)
- [X] T093 [US5] Write failing end-to-end tests in `tests/e2e/loans.e2e.ts`: the independent test above with the ">" button after deleting the payment and none after deleting the loan (Story 4 scenario 6), and Story 5 scenarios 2 to 5

### Implementation for User Story 5

- [X] T094 [US5] Check edited values against the saved loan in `src-tauri/src/loans/validation.rs`, following every field of T033 and T050 and never changing `Loan.kind`, as defined in data-model.md (depends on T087)
- [X] T095 [US5] Edit, rename, and delete a loan, and delete a payment, each in one transaction in `src-tauri/src/loans/repository.rs`. Before a loan is deleted, write its label to `Planned expense.deleted_loan_label` as defined in data-model.md. Add the four commands to `src-tauri/src/commands.rs` and `src-tauri/src/lib.rs`. See all Rust tests pass (depends on T088, T089, T094)
- [X] T096 [P] [US5] Add the four commands to `src/api/commands.ts`, and their default answers to `src/api/mock-commands.ts` (depends on T087)
- [X] T097 [P] [US5] Start `src/loans/LoanForm.tsx` and `src/loans/LoanFormDialog.tsx` from a saved loan, and build `src/loans/DeleteLoanDialog.tsx` and `src/loans/DeletePaymentDialog.tsx` with the shared `DeleteDialog` (depends on T090, T091)
- [X] T098 [US5] Offer the actions in `src/loans/LoanRow.tsx`, `src/loans/LoansPage.tsx`, `src/loans/LoanDetailsView.tsx`, and `src/loans/LoanHistory.tsx` with the shared `RowActions` (depends on T091, T092)
- [X] T099 [US5] Open, save, and confirm all of them in `src/App.tsx` (depends on T096, T097, T098)
- [X] T100 [US5] Run all checks, including `tests/e2e/loans.e2e.ts`, and fix what fails (depends on T093, T095, T099)

**Checkpoint**: All five stories work

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Checks that span every story. Any bug found gets a failing test before its fix

- [X] T101 [P] Extend `tests/e2e/responsive.e2e.ts` at the existing sizes with the longest name, the largest amounts, and 3,650 payments: the list, the details, each kind of the loan form with every error, both payment forms, both delete questions, the notification with its button, the entries of loans in both lists, and a budget with loans in the page, the form, and the home page. Nothing scrolls sideways, is clipped, or overlaps
- [X] T102 [P] Extend `tests/e2e/accessibility.e2e.ts`: WCAG 2.1 AA for the Loans page with and without loans, the details, each form with errors, the delete questions, the notification with its button, and a budget with what is due and not planned; headings in the right order; what is left is the largest text of the details; and steps 4 to 8 of the quickstart with only the keyboard
- [X] T103 [P] Extend `src-tauri/tests/large_history.rs` with 100 loans with 100 payments each and 100 budgets that cover all of them: every kind of change, including those to loans and payments, and reading everything again stay within 1 second. In `tests/e2e/large-history.e2e.ts`, time the same on screen, the start with and without loans, and opening a loan with 3,650 payments, with the limits of SC-007 for an optimized build
- [X] T104 [P] Extend `tests/e2e/upgrade.e2e.ts`: opening data from before this feature shows every entry, balance, and budget as before, and no loans
- [X] T105 [P] Describe loans in `README.md` and under "New" in `CHANGELOG.md`, and check that what "Before you update" says there still holds
- [X] T106 [P] Point here from what no longer holds in `specs/001-log-income-expenses/spec.md`, `specs/003-manage-accounts/spec.md`, `specs/003-manage-accounts/data-model.md`, `specs/004-edit-account-balance/spec.md`, `specs/005-plan-budgets/spec.md`, `specs/005-plan-budgets/data-model.md`, `specs/005-plan-budgets/contracts/ui.md`, and `specs/005-plan-budgets/contracts/tauri-commands.md`
- [X] T107 Compare screenshots of the Loans page, the details, each form, the delete questions, the notification, and a budget with loans, at 1000 by 760 and 360 by 640 pixels, against every row under "Design rules" in `specs/006-track-loans/contracts/ui.md` and every rule in `Designs/design.md`, and fix each difference (depends on T101, T102)
- [X] T108 Review all changed code against every principle in `.specify/memory/constitution.md`, and fix or document each exception (depends on T107)
- [X] T109 Run all checks one last time, then every scenario, the time limits with an optimized build, and "Existing data" in `specs/006-track-loans/quickstart.md`. Hearing it with a screen reader may need a person (depends on T101 to T108)
- [ ] T110 After pushing with the owner's approval, confirm that `.github/workflows/ci.yml` passes on Windows, macOS, and Linux (depends on T109)
- [ ] T111 Ask the project owner to arrange the check with at least 10 people who have not used the feature, telling them only what to achieve (SC-001, SC-002), and record the result in `specs/006-track-loans/usability-results.md`. This needs real people and cannot be automated

---

## Dependencies & Execution Order

### Phase Dependencies

```text
Setup → Foundational → US1 → US2 → US3 → US4 → US5 → Polish
```

- **Foundational**: Blocks every story, and must not change what users see.
- **Polish**: Needs all five stories.

### User Story Dependencies

- **US1**: Needs only the foundation.
- **US2**: Needs the forms, the page, and payments from US1.
- **US3**: Needs installment loans from US1. Loans without due dates in a budget need US2.
- **US4**: Needs the page from US1. It does not need US3, and its tests for personal loans need US2.
- **US5**: Needs both forms from US1 and US2, and the history from US4 to delete a payment. Its tests of deleted loans in budgets need US3.

The stories edit some of the same files, above all `src/App.tsx`, `src/App.test.tsx`, `src/loans/LoanForm.tsx`, and `tests/e2e/loans.e2e.ts`, so take them in order.

### Within Each User Story

- Tests are written and seen to fail before the code.
- Fixtures first, then Rust, then the frontend. In the frontend: types and commands, shared components, the form or page, then `src/App.tsx`.

## Parallel Examples

```text
Foundation:    T004, T005, T006, T007, T011; then T013, T014, and T015 beside T012 and T016
User Story 1:  T024, T028, T029, T030; then T035 beside T033
User Story 2:  T045, T046, T047 beside T042; then T052 and T054 beside T050
User Story 3:  T057, T061, T062, T063; then T069 beside T066
User Story 4:  T075, T076, T077; then T082 and T083 beside T080
User Story 5:  T090 and T091 beside T087; then T096 and T097 beside T094
Polish:        T101 to T106 (write together, run end-to-end tests one at a time)
```

## Implementation Strategy

### MVP First

1. Finish Setup and Foundational.
2. Finish User Story 1, then stop and try it with a separate data folder. An installment loan can be added and paid, and is still there after a restart.

This shows whether the form, the page, and payments are right. Do not release it alone: until User Story 5, a payment that was recorded by mistake cannot be undone, and its
account cannot be deleted.

### Incremental Delivery

Build one story at a time. At each checkpoint, run all checks and confirm that earlier stories still work. Release after the fifth story and
the final checks, together with accounts, balance adjustments, and budgets (003 to 005), so that users change their database only once.

## Notes

- Commit after each task or small group, when the owner has agreed to commits.
- Try the app only with a separate `POCKET_DATA_DIR` until the feature is released, never with real entries.
- The two agreed exceptions to `Designs/design.md` from 003 still apply. There are no new ones.
- Names and amounts of loans must never be written to logs.
