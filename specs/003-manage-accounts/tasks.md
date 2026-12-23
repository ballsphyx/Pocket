# Tasks: Manage Accounts

**Input**: Design documents from `/specs/003-manage-accounts/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Required. Constitution principles V and VI call for tests before code, at unit, integration, and end-to-end level.

**Organization**: Tasks are grouped by user story, so that each story can be built and tested in turn.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task in the same group)
- **[Story]**: The user story the task belongs to
- "Failing tests" means the tests are run and seen to fail for the expected reason before the code is written
- Rust unit tests sit inside the file they cover; frontend unit tests sit beside it
- A check that protects behavior that already works, such as refusing a database from a newer version, may pass at once. Note which ones do
- In Rust, add only the empty types and functions needed for a new test to compile, so that it fails on its check and other tests still run
- "All checks" means every command under "Automated checks" in `specs/003-manage-accounts/quickstart.md`
- Exact texts, sizes, names, and behavior come from `specs/003-manage-accounts/contracts/ui.md`, exact error messages from `specs/003-manage-accounts/contracts/tauri-commands.md` (FR-038), and every look from `Designs/design.md`
- End-to-end tests open real windows. Close each window before opening the next, and never run two at once

## Phase 1: Setup

**Purpose**: A known good starting point. There is nothing to install.

- [X] T001 Run all checks from `specs/003-manage-accounts/quickstart.md` before changing any code, and note the results, so that later failures can be told apart

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Every entry belongs to an account in the database and in Rust. The form saves to the first account without showing it, so users see no difference yet.

**⚠️ CRITICAL**: No story can start until this phase is complete

### Tests for the foundation

> Write these first and see them fail

- [X] T002 [P] Write failing tests in `src-tauri/tests/migration.rs`, on databases made by hand with the SQL of migration step 1 and `user_version` 1. With one entry and with 10,000: every value and ID stays the same, one account "Cash" of type `cash` holds them all, and its balance equals the old Total Balance. Without entries, there is no account. An ID that was deleted before is not used again. "Cash" does not come back after the test renames it, or deletes it once unused, straight in the database, and the app is reopened. When the step fails, such as because a table `accounts` already exists, every command that uses the database returns `storage`, the old entries are unchanged, and it works once the cause is gone. When a second process is killed at different moments while it moves 10,000 entries, in the same way as in `src-tauri/tests/interruption.rs`, opening the database again gives every entry unchanged in one "Cash". A database from a newer version than the app is refused and left unchanged
- [X] T003 [P] Extend `src-tauri/tests/database.rs` with failing checks that the tables refuse: an entry without an account or with one that does not exist, a transfer without a second account, with the same one twice, or with a category, income or an expense with a second account or without a category, two accounts with the same `name_key`, an unknown account type, and deleting an account in use. Give the valid rows in existing tests an account
- [X] T004 [P] Add `accountId` to `tests/fixtures/entry.json`, `tests/fixtures/entry-without-note.json`, `tests/fixtures/entry-input.json`, and `tests/fixtures/entry-input-required-only.json` (null there), `accounts` with two accounts and `accountId` to `tests/fixtures/overview.json`, and the field `account` to `tests/fixtures/validation-error.json`. Leave out `inUseMessage` and `toAccountId` until T075 and T059. See the shared-example tests in `src-tauri/src/entries/model.rs`, `src-tauri/src/entries/repository.rs`, and `src-tauri/src/error.rs` fail, and `npm run typecheck` for `src/api/commands.test.ts`
- [X] T005 [P] Write failing unit tests in `src-tauri/src/entries/validation.rs`: a missing account and one that does not exist both give "Choose an account.", together with every other invalid field, and an account that exists is kept
- [X] T006 Add helpers to `src-tauri/tests/common/mod.rs` that open the app with one account, add an account straight to the database, and read the balance of an account from `get_overview`. Give `expense_input` and `insert_expenses` that account. Make existing tests in `src-tauri/tests/*.rs` use them without changing what they expect
- [X] T007 Write failing integration tests in `src-tauri/tests/log_entry.rs` and `src-tauri/tests/correct_entry.rs`: an entry changes only the balance of its account and the Total Balance; changing its account, its amount, or both moves the right amounts; deleting it corrects its account; an entry without an account that exists is never saved, for a new entry and for an edit; accounts and balances are the same after a restart; without accounts, `accounts` is empty and the Total Balance is 0 (depends on T006)

### Implementation of the foundation

- [X] T008 Add migration step 2 in SQL to `src-tauri/src/database.rs` without touching step 1, and turn foreign keys on for each connection (research.md sections 1 to 3). Tables, checks, and steps follow data-model.md `Account.id`, data-model.md `Account.name`, data-model.md `Account.name_key`, data-model.md `Account.account_type`, data-model.md `Entry.entry_type`, data-model.md `Entry.account_id`, data-model.md `Entry.to_account_id`, data-model.md `Entry.category`, and "Existing data" there (depends on T002, T003)
- [X] T009 Create `src-tauri/src/accounts/mod.rs`, `src-tauri/src/accounts/model.rs`, and `src-tauri/src/accounts/repository.rs`, and register the module in `src-tauri/src/lib.rs`. The model has `Account` and `AccountType`, with the keys of data-model.md `Account.account_type`. `read_accounts` returns all accounts in the order of data-model.md `Account.id`, each with the balance from "Balances" in data-model.md, in one query (depends on T004, T008)
- [X] T010 Add the account to `src-tauri/src/entries/model.rs`, `src-tauri/src/entries/validation.rs`, `src-tauri/src/entries/repository.rs`, `src-tauri/src/commands.rs`, and `Field` in `src-tauri/src/error.rs`, following data-model.md `Entry.account_id`. Validate a new entry inside the transaction that saves it, as edits already are, so that the account is checked against the saved data at that moment (FR-040). `Overview` also returns `accounts`, read in the same transaction, and its balance is their sum (depends on T005, T007, T009)
- [X] T011 [P] Add `Account`, `accounts`, `accountId`, and the field `account` to `src/api/types.ts` as in the command contract, but without `inUseMessage` (T077), `toAccountId`, and transfers (T063), and one account to the default answer in `src/api/mock-commands.ts`. Pass the accounts through `src/App.tsx` and `src/entries/EntryFormDialog.tsx` to `src/entries/EntryForm.tsx`, which sends the first account for a new entry and the saved one for an edit. Existing frontend tests get an account without changing what they expect (depends on T004)
- [X] T012 [P] In `tests/e2e/support/app.ts`, start with one account "Wallet" by default, add a way to start without accounts, and give `startWithExpenses` that account. Add accounts straight to the test database, as `startWithExpenses` adds entries (depends on T008)
- [X] T013 Run all checks from `specs/003-manage-accounts/quickstart.md`, and fix what fails. No existing test in `src/` or `tests/e2e/` may expect anything different (depends on T010, T011, T012)

**Checkpoint**: With existing entries, the app looks and works as before, and they are all in "Cash". A new installation has no account until Story 1, so nothing can be logged in it yet

---

## Phase 3: User Story 1 - Add My Accounts (Priority: P1) 🎯 MVP

**Goal**: A new page, reached from the navigation bar, lists the user's accounts and lets them add more.

**Independent Test**: With no accounts, open Accounts, add one of each type, restart the app, and confirm that all three are listed with the correct names, types, and balances

### Tests for User Story 1

> Write these first and see them fail

- [X] T014 [P] [US1] Add `tests/fixtures/account.json` and `tests/fixtures/account-input.json`, and the fields `name` and `accountType` to `tests/fixtures/validation-error.json`. Compare them with failing tests in `src-tauri/src/accounts/model.rs`, `src-tauri/src/error.rs`, and `src/api/commands.test.ts`
- [X] T015 [P] [US1] Write failing unit tests in `src-tauri/src/accounts/validation.rs`: a name that is empty or only spaces; 50 and 51 characters, also with ñ and emoji; surrounding spaces, runs of spaces, and line breaks; a name taken in other case, such as "PIÑA" and "piña", with the message showing the name as saved; a missing type; and both fields reported at once
- [X] T016 [P] [US1] Write failing integration tests through `create_account` in `src-tauri/tests/accounts.rs`: each type is added with a balance of 0, accounts are listed in the order in which they were added, they are unchanged after a restart, a refused one changes nothing, one that cannot be stored gives `storage` with the new text of the command contract, and a name that another open window has just taken is refused (FR-040). Add `create_account` to `src-tauri/tests/common/mod.rs`
- [X] T017 [P] [US1] Write failing tests in `src/components/ChoiceSwitch.test.tsx`: a named group of radio buttons, nothing chosen at first when asked for, the chosen one solid white, an error linked to the group and marked so that a rejected save can move focus to it, and a choice that cannot be used with its reason
- [X] T018 [P] [US1] Rename `src/entries/EntriesSection.test.tsx` to `src/entries/OverviewSection.test.tsx`, and add a failing test for a loading text given by the page
- [X] T019 [P] [US1] Write failing tests in `src/accounts/AccountRow.test.tsx` and `src/accounts/AccountsPage.test.tsx`: name, type as text and icon, and balance in the given order; a negative balance with a minus sign; the message without accounts; "Add account" as the only main action with and without accounts; and loading and failure, without a message that there are none
- [X] T020 [P] [US1] Write failing tests in `src/accounts/AccountForm.test.tsx` and `src/accounts/AccountFormDialog.test.tsx`: an empty name and no type at first, the sentence about ₱0.00, no field for a starting balance, errors beside their fields with focus on the first, kept values after a refusal or failure, one save when pressed repeatedly, and the question before losing changes
- [X] T021 [P] [US1] Write failing tests in `src/navigation/NavigationBar.test.tsx`: "Income/Expense" and then "Accounts", each with an icon, a tooltip in the strip, and the mark of the open page. Replace the check that there is exactly one page button
- [X] T022 [US1] Write failing tests in `src/App.test.tsx`: the Accounts page opens with its name for screen readers and focus at its start, a new account is saved, confirmed with its name, and listed, focus returns to "Add account", a saved account that cannot be shown says so with "Try again" (FR-039), and loading, failure, and "Try again" are shared by all three pages
- [X] T023 [P] [US1] Add helpers for the Accounts page and its form to `tests/e2e/support/screen.ts`, and let `pageButton` choose a page. Write failing end-to-end tests in `tests/e2e/accounts.e2e.ts` for scenarios 1 to 7 of Story 1, and check that the navigation bar cannot be used while the form is open. Correct the tests in `tests/e2e/navigation.e2e.ts` and `tests/e2e/accessibility.e2e.ts` that expect a single page button. Scenarios 8 and 9 are covered by T022, because the real app cannot be made to load slowly or fail on request

### Implementation for User Story 1

- [X] T024 [US1] Add `AccountInput` to `src-tauri/src/accounts/model.rs`, `src-tauri/src/accounts/validation.rs`, inserting to `src-tauri/src/accounts/repository.rs`, the two fields and the new `storage` text to `src-tauri/src/error.rs`, and `create_account` to `src-tauri/src/commands.rs` and `src-tauri/src/lib.rs`. Validate and insert in one transaction. Follow data-model.md `Account.name`, data-model.md `Account.name_key`, and data-model.md `Account.account_type`, with spaces and letter case as in research.md section 4 (depends on T014, T015, T016)
- [X] T025 [P] [US1] Add `AccountInput` and the new fields to `src/api/types.ts`, and `createAccount` to `src/api/commands.ts` (depends on T014)
- [X] T026 [P] [US1] Build `src/components/ChoiceSwitch.tsx` from `src/entries/EntryTypeSwitch.tsx`, use it in `src/entries/EntryForm.tsx`, and delete the old file (depends on T017)
- [X] T027 [P] [US1] Rename `src/entries/EntriesSection.tsx` to `src/entries/OverviewSection.tsx`, with a loading text given by the page, and update `src/home/HomePage.tsx` and `src/entries/IncomeExpensePage.tsx` (depends on T018)
- [X] T028 [US1] Create `src/accounts/describe-account.ts` with the labels and icons of the types, `src/accounts/AccountRow.tsx`, and `src/accounts/AccountsPage.tsx`, built on `OverviewSection` (depends on T019, T025, T027)
- [X] T029 [US1] Build `src/accounts/AccountForm.tsx` and `src/accounts/AccountFormDialog.tsx` from `TextField`, `ChoiceSwitch`, and `Dialog`. Share the handling of errors, focus, and unsaved changes with `src/entries/EntryForm.tsx` and `src/entries/EntryFormDialog.tsx` where it is the same (depends on T020, T025, T026)
- [X] T030 [P] [US1] Add the Accounts page to `src/navigation/pages.ts`, following data-model.md `Current page`, and its button with an icon to `src/navigation/NavigationBar.tsx` (depends on T021)
- [X] T031 [US1] Show the Accounts page and the form for a new account in `src/App.tsx`, following data-model.md `Open dialog`, and let notifications name an account (depends on T022, T028, T029, T030)
- [X] T032 [US1] Run all checks from `specs/003-manage-accounts/quickstart.md`, and fix what fails (depends on T023, T024, T031)

**Checkpoint**: Accounts can be added and seen. Entries still go to the first one

---

## Phase 4: User Story 2 - Log Income and Expenses to an Account (Priority: P2)

**Goal**: Users choose the account of every entry and see it wherever the entry is shown. Without an account, nothing can be logged.

**Independent Test**: With accounts "Wallet" and "GCash", log an expense to "Wallet" and confirm that only the balance of "Wallet" and the Total Balance go down by its amount

Rust already does its part since the foundation (T007, T010).

### Tests for User Story 2

> Write these first and see them fail

- [X] T033 [P] [US2] Write failing tests in `src/components/SelectField.test.tsx`, `src/entries/EntryForm.test.tsx`, and `src/entries/EntryFormDialog.test.tsx`: a required account field with the saved balance beside each name, negative ones with a minus sign; nothing chosen with two accounts; the only account already chosen, which does not count as a change when closing; the saved account when editing; the error for a missing account; the account kept when switching between income and expense; and a closed field that shortens long text with "…"
- [X] T034 [P] [US2] Write failing tests in `src/entries/EntryRow.test.tsx`, `src/entries/EntryList.test.tsx`, and `src/entries/DeleteEntryDialog.test.tsx`: the name of the account in both lists, in full and wrapping, in the names of the row's buttons, and in the delete question
- [X] T035 [P] [US2] Write failing tests in `src/entries/IncomeExpensePage.test.tsx`: without accounts, the message and "Go to Accounts" as the main action instead of "Log"; and neither button while loading or after a failure (FR-014)
- [X] T036 [US2] Write failing tests in `src/App.test.tsx`: "Go to Accounts" opens the page and moves focus to its start, an entry is saved to the chosen account, an edit can change it, every page shows the new balances, focus goes to the list when "Log" is gone because the balances could not be refreshed, and an entry refused because its account is gone updates the accounts, clears that choice, and keeps the message and all other values (FR-040)
- [X] T037 [P] [US2] Let `logEntry` in `tests/e2e/support/screen.ts` choose an account. Write failing end-to-end tests for scenarios 1 to 4, 7, and 10 of Story 2 in `tests/e2e/log-expense.e2e.ts` and `tests/e2e/log-income.e2e.ts`, and for scenarios 5 and 6 in `tests/e2e/correct-entry.e2e.ts`
- [X] T038 [P] [US2] Write end-to-end tests in `tests/e2e/upgrade.e2e.ts` for scenarios 8, 9, and 11 of Story 2, starting from databases made with the SQL of migration step 1 and `user_version` 1 in `tests/e2e/support/app.ts`. For scenario 11, make the change fail with an existing table `accounts`, remove it from outside, and press "Try again". See the checks on the shown account fail

### Implementation for User Story 2

- [X] T039 [P] [US2] Shorten long text in the closed field of `src/components/SelectField.tsx`, and add the account to `src/entries/EntryForm.tsx` and `src/entries/EntryFormDialog.tsx`, following data-model.md `Log form` and data-model.md `Entry.account_id`. A choice that is no longer among the accounts is cleared, and its message stays (FR-040). Remove the hidden first account from T011 (depends on T033)
- [X] T040 [P] [US2] Find an account by its ID in `src/accounts/describe-account.ts`, and show its name in `src/entries/EntryRow.tsx`, `src/entries/EntryList.tsx`, and `src/entries/DeleteEntryDialog.tsx`. A row is still drawn again only when its entry or the name of its account changes (depends on T034)
- [X] T041 [US2] Show the message and "Go to Accounts", or neither button, in `src/entries/IncomeExpensePage.tsx` (depends on T035)
- [X] T042 [US2] Pass the accounts to both lists and all dialogs in `src/App.tsx` and `src/home/HomePage.tsx`, connect "Go to Accounts", and update the accounts after a refusal at `account` (depends on T036, T039, T040, T041)
- [X] T043 [US2] Run all checks from `specs/003-manage-accounts/quickstart.md`, and fix what fails (depends on T037, T038, T042)

**Checkpoint**: Every entry has an account that the user can see and choose

---

## Phase 5: User Story 3 - See My Accounts on the Home Page (Priority: P3)

**Goal**: The home page shows the first 4 accounts beside or below the Total Balance.

**Independent Test**: With three accounts, open the app and confirm that each has a card beside the Total Balance that is smaller than it, and that the balances add up to the Total Balance. Add two more, and confirm that only four have a card and that "See more" opens the Accounts page

### Tests for User Story 3

> Write these first and see them fail

- [X] T044 [P] [US3] Write failing tests in `src/accounts/AccountCards.test.tsx`: a list named "Accounts" with the name, type, icon, and balance of the first 4 in order; a negative balance with a minus sign and in red; a long name on one line that screen readers get in full; a balance that wraps; "See more" with 5 accounts but not with 4; and no other actions
- [X] T045 [P] [US3] Write failing tests in `src/home/HomePage.test.tsx`: the Total Balance, then the cards, then "Recently added"; without accounts, the message, "Go to Accounts" as the main action, and "Nothing here yet." in the list; with accounts but no entries, the existing invitation; and neither cards nor either button while loading or after a failure
- [X] T046 [US3] Write failing tests in `src/App.test.tsx`: "See more" and "Go to Accounts" on the home page open the Accounts page with focus at its start, and the cards show new balances after an entry is logged, edited, or deleted
- [X] T047 [P] [US3] Write failing end-to-end tests in `tests/e2e/accounts.e2e.ts` for scenarios 1 to 7 of Story 3 (transfers in scenario 5 follow in T067). Also check that the cards are beside the Total Balance from a page area of 672 pixels and below it at 671, that each is at most half as wide as it with smaller text (FR-019), and that 4 balances are visible without scrolling at 1000 by 760 (SC-008)
- [X] T048 [P] [US3] Run the check in `tests/e2e/navigation.e2e.ts` that the page is laid out only once also on the home page with 5 accounts, and that the cards change their place at most once

### Implementation for User Story 3

- [X] T049 [US3] Build `src/accounts/AccountCards.tsx` with `glass` cards in two columns and a quiet "See more" (depends on T044)
- [X] T050 [US3] Lay out the Total Balance and the cards in `src/home/HomePage.tsx` with a container query at `@2xl`, as in research.md section 10, and show the message and "Go to Accounts" without accounts (depends on T045, T049)
- [X] T051 [US3] Connect both buttons in `src/App.tsx` (depends on T046, T050)
- [X] T052 [US3] Run all checks from `specs/003-manage-accounts/quickstart.md`, and fix what fails (depends on T047, T048, T051)

**Checkpoint**: The home page answers "where is my money?"

---

## Phase 6: User Story 4 - Transfer Money Between Accounts (Priority: P4)

**Goal**: The Log form can also record a transfer, which moves money between two accounts without changing the Total Balance.

**Independent Test**: With "BPI" at ₱5,000.00 and "Wallet" at ₱200.00, transfer ₱1,000.00 from "BPI" to "Wallet" and confirm balances of ₱4,000.00 and ₱1,200.00, with the same Total Balance and no new income or expense

### Tests for User Story 4

> Write these first and see them fail

- [X] T053 [P] [US4] Write failing unit tests in `src-tauri/src/entries/validation.rs`: each account of a transfer missing, not existing, or the same, with its own message; a category that is ignored; the same rules for amount, note, and date and time; a `toAccountId` that is ignored for income and expenses; and an edit that would turn a transfer into an entry, or an entry into a transfer, refused at `entryType`, while income and expense can still change into each other
- [X] T054 [P] [US4] Write failing integration tests in `src-tauri/tests/transfers.rs`: both balances change and the Total Balance does not; a transfer larger than the balance is accepted; editing every field and deleting correct both balances; both lists hold transfers and entries together in the right order; `limit`, `hasMore`, and the 10 in `recentlyAdded` count them together; refused changes change nothing; and everything is the same after a restart
- [X] T055 [US4] Write a failing test in `src-tauri/tests/transfers.rs` that makes at least 1,000 random additions, edits, and deletions of entries and transfers over several accounts, compares every balance and the Total Balance with a separate calculation after each, and again after a restart (SC-004). Use a small generator with a fixed start value instead of a new dependency, and print that value when a check fails. Also check that a balance of ₱11,000,000,000,000.00 is exact (FR-006) (depends on T054)
- [X] T056 [P] [US4] Extend `src-tauri/tests/interruption.rs` so that the app is also stopped during new, edited, and deleted transfers, and afterwards both balances include each, or neither does
- [X] T057 [P] [US4] Write failing tests in `src/entries/EntryForm.test.tsx` and `src/entries/EntryFormDialog.test.tsx`: "Transfer" as the third choice; what is kept and cleared in every direction of the switch, including error messages (FR-036); "From" and "To" with their own errors; "Transfer" that cannot be chosen with one account, with the reason; no "Transfer" when editing an entry and no switch when editing a transfer; focus that stays on the switch; the two texts for screen readers; and the titles and save button for transfers
- [X] T058 [P] [US4] Write failing tests in `src/entries/EntryRow.test.tsx`, `src/entries/EntryList.test.tsx`, `src/entries/DeleteEntryDialog.test.tsx`, `src/entries/NotifiedAmount.test.tsx`, and `src/format/peso.test.ts`: a transfer has its own icon, the word "Transfer", both accounts with an arrow that screen readers get as "From BPI to Wallet", and an amount without a sign or color; its note is shortened only at home; its delete question and notification show both accounts; and ₱11,000,000,000,000.00 is shown exactly
- [X] T059 [P] [US4] Add `tests/fixtures/transfer.json` and `tests/fixtures/transfer-input.json`, `toAccountId` to every entry in `tests/fixtures/*.json`, a transfer to `tests/fixtures/overview.json`, and the fields `entryType` and `toAccount` to `tests/fixtures/validation-error.json`. Change the text in `tests/fixtures/not-found-error.json` to the one for an entry or transfer in the command contract. See the shared-example tests in `src-tauri/src/entries/model.rs`, `src-tauri/src/entries/repository.rs`, `src-tauri/src/error.rs`, and `src/api/commands.test.ts` fail
- [X] T060 [US4] Write failing tests in `src/App.test.tsx`: a transfer is logged, edited, and deleted with the right notification, all three pages show the result, a transfer that is gone or cannot be stored is explained (FR-039), and one refused because either account is gone updates the accounts and clears only that choice (FR-040)
- [X] T061 [P] [US4] Add helpers for transfers to `tests/e2e/support/screen.ts`, and write failing end-to-end tests in `tests/e2e/transfers.e2e.ts` for scenarios 1 to 10 of Story 4

### Implementation for User Story 4

- [X] T062 [US4] Add transfers to `src-tauri/src/entries/model.rs`, `src-tauri/src/entries/validation.rs`, `src-tauri/src/entries/repository.rs`, `src-tauri/src/commands.rs`, and the two fields to `src-tauri/src/error.rs`, with the new `notFound` text, following data-model.md `Entry.entry_type`, data-model.md `Entry.account_id`, data-model.md `Entry.to_account_id`, and data-model.md `Entry.category`. Make sure that a transfer with a category, or income without one, cannot be expressed in the Rust types (depends on T053, T054, T055, T056, T059)
- [X] T063 [P] [US4] Split `Entry` into `IncomeOrExpense` and `Transfer`, and add the new fields, in `src/api/types.ts` (depends on T059)
- [X] T064 [US4] Add "Transfer", "From", and "To" to `src/entries/EntryForm.tsx` and `src/entries/EntryFormDialog.tsx`, following the table on switching in data-model.md `Screen state` (depends on T057, T063)
- [X] T065 [US4] Show transfers in `src/entries/EntryRow.tsx`, `src/entries/EntryList.tsx`, `src/entries/DeleteEntryDialog.tsx`, `src/entries/NotifiedAmount.tsx`, and `src/entries/describe-entry.ts` (depends on T058, T063)
- [X] T066 [US4] Handle transfers in `src/App.tsx`, and update the accounts also after a refusal at `toAccount` (depends on T060, T064, T065)
- [X] T067 [US4] Add a transfer to the check of the cards for scenario 5 of Story 3 in `tests/e2e/accounts.e2e.ts` (depends on T066)
- [X] T068 [US4] Run all checks from `specs/003-manage-accounts/quickstart.md`, and fix what fails (depends on T061, T062, T067)

**Checkpoint**: Money can move between accounts, and the balances always add up

---

## Phase 7: User Story 5 - Correct or Remove an Account (Priority: P5)

**Goal**: Users can rename an account, change its type, and delete it when nothing uses it.

**Independent Test**: Rename an account that has entries, and confirm that the new name appears on every page and that no balance has changed. Remove an account that was never used, and confirm that it is gone

### Tests for User Story 5

> Write these first and see them fail

- [X] T069 [P] [US5] Write failing unit tests in `src-tauri/src/accounts/model.rs` for the `inUse` message: only entries, only transfers, both, and one of each. In `src-tauri/src/accounts/validation.rs`, write failing tests that an account keeps its own name, also in other case, but cannot take another's
- [X] T070 [P] [US5] Write failing integration tests in `src-tauri/tests/accounts.rs`: a new name and type are saved without changing balances, entries, or the order; an unused account is deleted for good; one in use is refused with the right counts, also with a balance of ₱0.00, and as either side of a transfer; it can be deleted once nothing uses it; `notFound` for an account that is gone; and nothing changes when storing fails. With two apps open on the same data, an entry cannot be saved to an account that the other has deleted, and an account that the other has just used cannot be deleted (FR-040)
- [X] T071 [P] [US5] Extend `src-tauri/tests/interruption.rs` so that the app is also stopped while accounts are added, edited, and deleted (FR-030)
- [X] T072 [P] [US5] Write failing tests in `src/accounts/AccountRow.test.tsx`, `src/accounts/AccountForm.test.tsx`, `src/accounts/AccountFormDialog.test.tsx`, and `src/accounts/DeleteAccountDialog.test.tsx`: Edit and Delete with the account in their names, the form filled with the saved values and without the sentence about ₱0.00, the discard question, the delete question with name and type, the explanation with only "Close" for an account in use, and a refusal or failure after confirming
- [X] T073 [US5] Write failing tests in `src/App.test.tsx`: an edit shows on every page and is confirmed by name, deleting is confirmed by name, focus moves to the "Accounts" panel, also after the last account, an account that is already gone is explained and the list updated, and a deletion refused with `inUse` shows its message and updates the accounts (FR-040)
- [X] T074 [P] [US5] Write failing end-to-end tests in `tests/e2e/accounts.e2e.ts` for scenarios 1 to 6 of Story 5, for the next account taking the place of a deleted one on the home page, and that the navigation bar cannot be used while the edit form, the delete question, or the explanation is open
- [X] T075 [US5] Add `inUseMessage` to `tests/fixtures/account.json` and to `tests/fixtures/overview.json`, once with a message and once null, and add `tests/fixtures/in-use-error.json`. See the shared-example tests in `src-tauri/src/accounts/model.rs`, `src-tauri/src/entries/repository.rs`, `src-tauri/src/error.rs`, and `src/api/commands.test.ts` fail

### Implementation for User Story 5

- [X] T076 [US5] Add `in_use_message` to `src-tauri/src/accounts/model.rs`, counting the uses in the query of `read_accounts` in `src-tauri/src/accounts/repository.rs`; editing and deleting there, each in one transaction that checks again; `inUse` to `src-tauri/src/error.rs`; and `update_account` and `delete_account` to `src-tauri/src/commands.rs` and `src-tauri/src/lib.rs`. Follow "Lifecycle of an account" in data-model.md, data-model.md `Account.name`, data-model.md `Account.name_key`, and data-model.md `Account.account_type` (depends on T069, T070, T071, T075)
- [X] T077 [P] [US5] Add `inUseMessage` and `inUse` to `src/api/types.ts`, and `updateAccount`, `deleteAccount`, and the new kind of error to `src/api/commands.ts` (depends on T075)
- [X] T078 [US5] Add Edit and Delete to `src/accounts/AccountRow.tsx` and `src/accounts/AccountsPage.tsx`, editing to `src/accounts/AccountForm.tsx` and `src/accounts/AccountFormDialog.tsx`, and build `src/accounts/DeleteAccountDialog.tsx`, sharing what is the same with `src/entries/DeleteEntryDialog.tsx` (depends on T072, T077)
- [X] T079 [US5] Connect editing and deleting accounts in `src/App.tsx`, following data-model.md `Open dialog` (depends on T073, T078)
- [X] T080 [US5] Run all checks from `specs/003-manage-accounts/quickstart.md`, and fix what fails (depends on T074, T076, T079)

**Checkpoint**: All five stories work. They are released together, after the final checks

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Checks that span every story. Any bug found gets a failing test before its fix

- [X] T081 [P] Extend `tests/e2e/responsive.e2e.ts` to all three pages and every new form and dialog at the existing sizes, with 7 accounts, a name of 50 characters, and the largest balances above and below zero: no sideways scrolling, clipping, or unintended overlap, balances that wrap, and a closed account field that ends with "…"
- [X] T082 [P] Extend `tests/e2e/accessibility.e2e.ts`: WCAG 2.1 AA on the Accounts page, the home page with and without accounts, and every new form and dialog, with every form of the bar; tab order and heading levels; the Total Balance as the largest text; and steps 3, 7, 8, and 14 of the quickstart with only the keyboard
- [X] T083 [P] Extend `src-tauri/tests/large_history.rs` to 10,000 entries, 1,000 transfers, and 20 accounts: every change to an entry, a transfer, or an account is in all balances within 1 second (SC-007)
- [X] T084 [P] Extend `tests/e2e/large-history.e2e.ts` and `tests/e2e/support/app.ts` with the same amounts: each change within 1 second, and the start. Also time the first start with an old database of 10,000 entries. As now, require under 2 seconds only when `POCKET_E2E_APP` is set (SC-007)
- [X] T085 [P] Add the cards, the account rows, and `ChoiceSwitch` to the contrast checks in `src/theme.test.ts`, where they use pairs of colors not yet covered
- [X] T086 [P] Read all text that users see in `src/` and `src-tauri/src/` against FR-038: "transfer" for a transfer, "entry" for income or an expense, and "entry" for both only about the list or form as a whole
- [X] T087 [P] Describe accounts and transfers in `README.md`, and point here from what no longer holds in `specs/001-log-income-expenses/contracts/ui.md`, `specs/001-log-income-expenses/contracts/tauri-commands.md`, `specs/001-log-income-expenses/data-model.md`, `specs/002-home-page/contracts/ui.md`, and `specs/002-home-page/contracts/tauri-commands.md`
- [X] T088 [P] Write the release notes in `CHANGELOG.md`: existing entries will be in an account named "Cash", which can be renamed; older versions cannot open the data afterwards; and Pocket makes no copy first. Whoever publishes a release puts this text where users see it before they update (FR-017)
- [X] T089 Compare screenshots of all pages, forms, and dialogs, with every form of the bar, against every row under "Design rules" in `specs/003-manage-accounts/contracts/ui.md` and every rule in `Designs/design.md`, and fix each difference (depends on T081, T082)
- [X] T090 Review all changed code against every principle in `.specify/memory/constitution.md`, and fix or document each exception
- [ ] T091 Run all checks one last time, then the start time on an optimized build, every scenario, and "Existing entries" in `specs/003-manage-accounts/quickstart.md`. The screen reader check may need a person (depends on T081 to T090)
  - Done on Linux on 2026-12-23, except for the screen reader check: all checks, the start time (0.9 seconds), every scenario, and an upgrade from `main`
- [ ] T092 After pushing with the owner's approval, confirm that `.github/workflows/ci.yml` passes on Windows, macOS, and Linux (depends on T091)
- [ ] T093 Ask the project owner to arrange the check with at least 10 people who have not used the feature, telling them only the goals (SC-003), with the times for a first account and for a second transfer (SC-001, SC-002), and record the result in `specs/003-manage-accounts/usability-results.md`. This needs real people and cannot be automated

### Change after Story 3: Cards Without a Gap

- [X] T094 [US3] Write failing tests in `src/accounts/AccountCards.test.tsx` and `tests/e2e/accounts.e2e.ts` for the arrangement of 1 to 4 cards at 1000 and 360 pixels: no gap, at most two rows, and the same height (FR-018). A card may now be as wide as the Total Balance's, so this replaces the check for half its width from T047 (FR-019)
- [X] T095 [US3] Arrange the cards in `src/accounts/AccountCards.tsx`, and look at 1 to 5 accounts in the app at both widths (depends on T094)

### Change after Story 5: Enough Money in the Account

- [X] T096 Write failing tests for FR-041 in `src-tauri/src/entries/validation.rs`, `src-tauri/src/accounts/model.rs`, `src-tauri/tests/log_entry.rs`, `src-tauri/tests/correct_entry.rs`, `src-tauri/tests/transfers.rs`, `src/entries/EntryForm.test.tsx`, `src/App.test.tsx`, `tests/e2e/log-expense.e2e.ts`, and `tests/e2e/transfers.e2e.ts`, and give the accounts of other tests money to spend
- [X] T097 Refuse an empty account and too large an amount in `src-tauri/src/entries/validation.rs`, and add `emptyMessage` to accounts and the field `balance` to errors (depends on T096)
- [X] T098 Show both messages in `src/entries/EntryForm.tsx`, and update outdated balances in `src/App.tsx` (depends on T097)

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
- **US2**: Needs the Accounts page from US1, which "Go to Accounts" opens.
- **US3**: Needs the labels and icons of types and the page from US1. It could be built before US2.
- **US4**: Needs the account field and rows from US2.
- **US5**: Needs the page and form from US1, and transfers from US4 to count what uses an account.

The stories edit some of the same files, above all `src/App.tsx`, so take them in order. Release all five together, because
users cannot go back to an older version after the first start.

### Within Each User Story

- Tests are written and seen to fail before the code.
- Fixtures first, then Rust, then the frontend. In the frontend: types, shared components, the page or form, then `src/App.tsx`.

## Parallel Examples

```text
Foundation:    T002, T003, T004, T005; later T011 beside T008 to T010
User Story 1:  T014, T015, T016, T017, T018, T019, T020, T021, T023; then T025, T026, T027, T030 beside T024
User Story 2:  T033, T034, T035, T037, T038; then T039 beside T040
User Story 3:  T044, T045, T047, T048
User Story 4:  T053, T054, T056, T057, T058, T059, T061; then T063 beside T062
User Story 5:  T069, T070, T071, T072, T074; then T077 beside T076
Polish:        T081 to T088 (write together, run end-to-end tests one at a time)
```

## Implementation Strategy

### MVP First

1. Finish Setup and Foundational.
2. Finish User Story 1, then stop and try it with an empty data folder. Accounts can be added and listed.

This is a point to stop and look, not a release: the first start already changes the user's data for good.

### Incremental Delivery

Build one story at a time. At each checkpoint, run all checks and confirm that earlier stories still work. Release after the
fifth story and the final checks.

## Notes

- Commit after each task or small group, when the owner has agreed to commits.
- Try the app only with a separate `POCKET_DATA_DIR` until the feature is released, never with real entries.
- There are two agreed exceptions to `Designs/design.md`: no visible page headings, and shortened notes on the home page (plan.md, Complexity Tracking).
- Account names, amounts, and notes must never be written to logs.
