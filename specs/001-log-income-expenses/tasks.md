# Tasks: Log Income and Expenses

**Input**: Design documents from `/specs/001-log-income-expenses/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Required. Constitution principles V and VI call for tests before code, at unit, integration, and end-to-end level.

**Organization**: Tasks are grouped by user story, so that each story can be built and tested in turn.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to
- "Failing tests" means the tests are run and seen to fail for the expected reason before the code is written
- Rust unit tests sit inside the file they cover; frontend unit tests sit beside it
- In Rust, add only the empty types and functions needed for a new test to compile, so that it fails on its check and other tests still run

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: A running empty app, with every check working

- [X] T001 Create the Tauri 2.13, React 19, TypeScript, and Vite app at the repository root, without overwriting `.specify/`, `.claude/`, or `specs/`: `package.json`, `index.html`, `tsconfig.json`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, and `.gitignore`. Set the window minimum width to 360 pixels
- [X] T002 [P] Add rusqlite 0.43 (bundled), rusqlite_migration 2.9, chrono, thiserror, and serde to `src-tauri/Cargo.toml`. Deny the `unsafe_code` and `clippy::unwrap_used` lints there, and allow `unwrap()` in tests through `src-tauri/clippy.toml`
- [X] T003 [P] Set up Tailwind CSS 4 with shared colors, spacing, and type sizes that meet WCAG 2.1 AA contrast in `src/theme.css`, and load it in `src/main.tsx`
- [X] T004 Set up Vitest with React Testing Library in `vite.config.ts` and `src/test-setup.ts`, and add the `test` and `typecheck` scripts to `package.json`
- [X] T005 Set up WebdriverIO with `@wdio/tauri-service` and `driverProvider: 'embedded'` in `tests/e2e/wdio.conf.ts`. Put the driver plugin behind an `e2e` Cargo feature in `src-tauri/Cargo.toml` and `src-tauri/src/lib.rs`, its permission in `src-tauri/tauri.e2e.conf.json`, and add the `test:e2e` script to `package.json`. Confirm the permission name against the installed plugin (research.md section 9)
- [X] T006 Write and pass one end-to-end test that opens the app and finds its heading in `tests/e2e/smoke.e2e.ts`. If the embedded provider cannot be made to work, stop and follow the fallback in plan.md
- [X] T007 Try separate date and time fields in the real app on Linux, including half-filled values, and record the result and the chosen approach in section 5 of `specs/001-log-income-expenses/research.md`
- [X] T008 Create the workflow that runs every check from quickstart.md on Windows, macOS, and Linux in `.github/workflows/ci.yml`, using a virtual display on Linux

**Checkpoint**: All checks pass locally on an empty app. CI can be confirmed once the branch is pushed

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Parts that every story needs

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Tests

- [X] T009 [P] Create shared JSON examples of `Entry`, `Categories`, `EntryInput`, and every `CommandError` kind from contracts/tauri-commands.md in `tests/fixtures/`
- [X] T010 [P] Write failing unit tests for entry types, category keys, labels, order, and which categories fit which type in `src-tauri/src/entries/model.rs`
- [X] T011 [P] Write failing integration tests in `src-tauri/tests/database.rs`: first open creates the schema, reopening keeps the data, the table refuses missing required values, unknown entry types, and amounts out of range, a damaged file gives an error and is left byte-for-byte unchanged, the database opens on first use, a failed open is retried on the next call, and the `POCKET_DATA_DIR` override is used only when test builds allow it
- [X] T012 [P] Write failing unit tests for peso display (including negatives) and 12-hour date display in `src/format/peso.test.ts` and `src/format/date-time.test.ts`
- [X] T013 [P] Write failing tests for labels, linked error messages, required-field marking, disabled state, and keyboard use of the shared controls in `src/components/Button.test.tsx`, `src/components/TextField.test.tsx`, and `src/components/SelectField.test.tsx`

### Implementation

- [X] T014 Implement `Entry`, `EntryType`, and the fixed categories in `src-tauri/src/entries/model.rs` and `src-tauri/src/entries/mod.rs`, following data-model.md `Entry.entry_type` and data-model.md `Entry.category` (depends on T010)
- [X] T015 Write failing serialization tests against `tests/fixtures/`, then implement the validation, not-found, and storage errors in `src-tauri/src/error.rs` (depends on T009)
- [X] T016 Implement opening, the first migration, and the list index in `src-tauri/src/database.rs`. The table follows data-model.md `Entry.id`, data-model.md `Entry.entry_type`, data-model.md `Entry.amount_centavos`, data-model.md `Entry.category`, data-model.md `Entry.note`, and data-model.md `Entry.occurred_at` (depends on T011, T015)
- [X] T017 Hold the connection behind a mutex, open it on first use, and retry after a failure in `src-tauri/src/lib.rs` and `src-tauri/src/database.rs`. Read `POCKET_DATA_DIR` only in debug and `e2e` builds (depends on T011, T016)
- [X] T018 [P] Implement peso and date display in `src/format/peso.ts` and `src/format/date-time.ts` (depends on T012)
- [X] T019 [P] Implement the shared controls in `src/components/Button.tsx`, `src/components/TextField.tsx`, and `src/components/SelectField.tsx` (depends on T013)
- [X] T020 Write failing tests against `tests/fixtures/` in `src/api/commands.test.ts`, then implement the shared types in `src/api/types.ts` and the command and error handling base in `src/api/commands.ts` (depends on T009)

**Checkpoint**: Foundation ready

---

## Phase 3: User Story 1 - Log an Expense (Priority: P1) 🎯 MVP

**Goal**: Save an expense with an amount, category, and optional note, and see it in the list

**Independent Test**: Save an expense with only an amount and a category, restart the app, and find it in the list with the correct details

### Tests for User Story 1

> Write these first and see them fail

- [X] T021 [P] [US1] Write failing unit tests for amount, category, and note validation, for reporting every invalid field at once, and for using the current minute when no date and time is given, in `src-tauri/src/entries/validation.rs`
- [X] T022 [P] [US1] Write failing integration tests for `list_categories`, `create_entry`, and `get_overview` through Tauri's mock runtime in `src-tauri/tests/log_entry.rs`: order, ties, the 100-entry limit, `hasMore`, reopening, and nothing saved after an error
- [X] T023 [P] [US1] Write failing tests for the amount field in `src/components/AmountField.test.tsx`: fixed ₱, commas while typing, cursor position when editing the middle and deleting across a comma, ignored typed commas and ₱, invalid text left visible, and accepted and refused pastes
- [X] T024 [P] [US1] Write failing integration tests with mocked commands in `src/App.test.tsx`: save and reset, errors with values kept and focus moved, one save per submission, loading, load failure with "Try again", saved but not refreshed, "Show more", and the empty list. Also write failing unit tests for the form in `src/entries/EntryForm.test.tsx`, and for the list and its rows in `src/entries/EntryList.test.tsx` and `src/entries/EntryRow.test.tsx`
- [X] T025 [P] [US1] Write a failing end-to-end test that logs an expense, restarts the app, and finds it in `tests/e2e/log-expense.e2e.ts`

### Implementation for User Story 1

- [X] T026 [US1] Implement shared validation in `src-tauri/src/entries/validation.rs` for data-model.md `Entry.amount_centavos`, data-model.md `Entry.category`, data-model.md `Entry.note`, and data-model.md `Entry.occurred_at`. For now, only an empty date and time is accepted; any given value is rejected until User Story 4 (depends on T021)
- [X] T027 [US1] Implement inserting an entry and reading the newest entries in `src-tauri/src/entries/repository.rs` (depends on T026)
- [X] T028 [US1] Implement `list_categories`, `create_entry`, and `get_overview` (entries and `hasMore` only) in `src-tauri/src/commands.rs`, and register them in `src-tauri/src/lib.rs`. `balanceCentavos` is added in User Story 3; until then this differs from the contract on purpose (depends on T027, T022)
- [X] T029 [US1] Add the three typed calls to `src/api/commands.ts` (depends on T028)
- [X] T030 [P] [US1] Implement the amount field in `src/components/AmountField.tsx` (depends on T023)
- [X] T031 [P] [US1] Write failing tests in `src/components/StatusMessage.test.tsx`, then implement the announced confirmation and error message, shown for at least 5 seconds, in `src/components/StatusMessage.tsx`
- [X] T032 [US1] Implement the form for expenses in `src/entries/EntryForm.tsx` (depends on T024, T029, T030)
- [X] T033 [P] [US1] Implement the list, "Show more", and empty state in `src/entries/EntryList.tsx` and `src/entries/EntryRow.tsx` (depends on T024)
- [X] T034 [US1] Connect form, list, loading, failures, and refreshing, with one column below 768 pixels and two above, in `src/App.tsx`, until T024 and T025 pass (depends on T032, T033, T031)

**Checkpoint**: Usable expense log

---

## Phase 4: User Story 2 - Log Income (Priority: P2)

**Goal**: Log income through the same form, with income categories

**Independent Test**: Save an income entry and find it listed as income, clearly different from an expense

### Tests for User Story 2

- [X] T035 [P] [US2] Write tests for saving income and for refusing an expense category on income in `src-tauri/tests/log_income.rs`. Shared validation may already satisfy these; if so, record that and add no Rust code. *Result: both passed at once, so no Rust code was added*
- [X] T036 [P] [US2] Add failing tests for switching type (category cleared, other values kept, matching categories offered) and for the income label in `src/entries/EntryForm.test.tsx` and `src/entries/EntryRow.test.tsx`
- [X] T037 [P] [US2] Write a failing end-to-end test for logging income in `tests/e2e/log-income.e2e.ts`

### Implementation for User Story 2

- [X] T038 [US2] Add the entry type switch and income categories to `src/entries/EntryForm.tsx` (depends on T036)
- [X] T039 [P] [US2] Show the type as text as well as color in `src/entries/EntryRow.tsx` (depends on T036)
- [X] T040 [US2] Run T035, T036, and T037, and fix what fails in `src/entries/EntryForm.tsx` or `src-tauri/src/entries/validation.rs` (depends on T038, T039)

**Checkpoint**: Income and expenses can both be logged

---

## Phase 5: User Story 3 - See the Total Balance (Priority: P3)

**Goal**: A Total Balance that always matches the saved entries

**Independent Test**: From empty, log income of ₱2,000.00 and an expense of ₱12.50, and see ₱1,987.50, including after a restart

### Tests for User Story 3

- [X] T041 [P] [US3] Write failing integration tests in `src-tauri/tests/total_balance.rs`: zero, positive, negative, unchanged after a rejected entry, and covering entries beyond the first 100
- [X] T042 [P] [US3] Write failing tests in `src/entries/BalanceCard.test.tsx` for zero, positive, and negative with a minus sign, and in `src/App.test.tsx` for the balance updating after a save and never showing ₱0.00 when loading fails
- [X] T043 [P] [US3] Write a failing end-to-end test for the balance, including a restart, in `tests/e2e/total-balance.e2e.ts`

### Implementation for User Story 3

- [X] T044 [US3] Calculate the balance in the same transaction as the entries in `src-tauri/src/entries/repository.rs`, return it from `get_overview` in `src-tauri/src/commands.rs`, and add an `Overview` example to `tests/fixtures/` (depends on T041)
- [X] T045 [P] [US3] Implement the balance display in `src/entries/BalanceCard.tsx` (depends on T042)
- [X] T046 [US3] Add the balance to `src/api/types.ts` and `src/App.tsx` until T042 and T043 pass (depends on T044, T045)

**Checkpoint**: The balance updates with every new entry

---

## Phase 6: User Story 4 - Log an Entry for a Past Date and Time (Priority: P4)

**Goal**: Set when an entry happened, but never in the future

**Independent Test**: Save an entry for yesterday at 18:30 and see that date and time in the list

### Tests for User Story 4

- [X] T047 [P] [US4] Write failing unit tests in `src-tauri/src/entries/validation.rs` with a fixed current time: past, current minute, next minute, before 1900, impossible dates, and only one of date or time
- [X] T048 [P] [US4] Write failing tests in `src/components/DateTimeField.test.tsx` for half-filled and invalid values, clearing, and labels
- [X] T049 [P] [US4] Write a failing end-to-end test for a past date, a rejected future date, and list order in `tests/e2e/past-date.e2e.ts`

### Implementation for User Story 4

- [X] T050 [US4] Accept and check given values for data-model.md `Entry.occurred_at` in `src-tauri/src/entries/validation.rs`, replacing the temporary rejection from T026 (depends on T047)
- [X] T051 [P] [US4] Implement the date and time fields in `src/components/DateTimeField.tsx`, using the approach recorded in T007 (depends on T048)
- [X] T052 [US4] Add the date and time to `src/entries/EntryForm.tsx` until T049 passes (depends on T050, T051)

**Checkpoint**: Late entries are recorded with the right date and time

---

## Phase 7: User Story 5 - Correct or Delete an Entry (Priority: P5)

**Goal**: Fix or remove any entry, with the list and balance following

**Independent Test**: Log an expense of ₱125.00, edit it to ₱12.50, then delete it. The list and balance are right each time, including after a restart

### Tests for User Story 5

- [X] T053 [P] [US5] Write failing unit tests for the edit-only date rules (cleared keeps the original, unchanged is always accepted) in `src-tauri/src/entries/validation.rs`
- [X] T054 [P] [US5] Write failing integration tests for `update_entry` and `delete_entry` in `src-tauri/tests/correct_entry.rs`: every field, changed type, missing entry, balance, and data unchanged after an error
- [X] T055 [P] [US5] Write failing tests for focus, Escape, and focus return in `src/components/Dialog.test.tsx`
- [X] T056 [P] [US5] Write failing tests in `src/entries/EditEntryDialog.test.tsx` and `src/entries/DeleteEntryDialog.test.tsx`: current values shown, discard question only after a change, values kept on failure, entry details in the delete question, and one action per submission. In `src/App.test.tsx`, cover the confirmation after each action, the new-entry form left untouched, focus moving to the list after a deletion, and a change that is saved but not refreshed
- [X] T057 [P] [US5] Write a failing end-to-end test for editing, cancelling, and deleting, including a restart, in `tests/e2e/correct-entry.e2e.ts`

### Implementation for User Story 5

- [X] T058 [US5] Add the edit rules for data-model.md `Entry.occurred_at` to `src-tauri/src/entries/validation.rs` (depends on T053)
- [X] T059 [US5] Implement finding, updating, and deleting an entry, each change in one transaction, in `src-tauri/src/entries/repository.rs` (depends on T058)
- [X] T060 [US5] Implement `update_entry` and `delete_entry` in `src-tauri/src/commands.rs`, register them in `src-tauri/src/lib.rs`, and add their typed calls to `src/api/commands.ts` (depends on T059, T054)
- [X] T061 [P] [US5] Implement the shared dialog in `src/components/Dialog.tsx` (depends on T055)
- [X] T062 [US5] Let `src/entries/EntryForm.tsx` start from an existing entry, and implement `src/entries/EditEntryDialog.tsx` with the discard question (depends on T060, T061, T056)
- [X] T063 [P] [US5] Implement the delete question in `src/entries/DeleteEntryDialog.tsx` (depends on T060, T061, T056)
- [X] T064 [US5] Add Edit and Delete buttons to `src/entries/EntryRow.tsx` and connect both dialogs in `src/App.tsx`, leaving the new-entry form untouched, until T057 passes (depends on T062, T063)

**Checkpoint**: All five stories work

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Checks that span every story. Any bug found gets a failing test before its fix

- [X] T065 [P] Add a test that saves, edits, and deletes with 10,000 entries, each refreshed within 1 second (SC-004), in `src-tauri/tests/large_history.rs`, and time the same steps on screen in `tests/e2e/large-history.e2e.ts`
- [X] T066 [P] Add an end-to-end test at 360 and 768 pixels wide for the screen and every dialog, with no sideways scrolling, clipping, or overlap, in `tests/e2e/responsive.e2e.ts`
- [X] T067 [P] Add an end-to-end test that logs, edits, and deletes with the keyboard alone, plus automated WCAG 2.1 AA checks, in `tests/e2e/accessibility.e2e.ts`
- [X] T068 [P] Add a test that stops the app during a change and finds it fully applied or not applied (FR-012) in `src-tauri/tests/interruption.rs`
- [X] T069 Add a check to `.github/workflows/ci.yml` that a release build does not contain the test driver plugin
- [X] T070 [P] Write setup, run, and test instructions in `README.md`
- [X] T071 Review all code against every principle in `.specify/memory/constitution.md`, especially borrowing, `.clone()`, naming, and `expect()` messages, and fix or document each exception
- [ ] T072 Run every scenario in `specs/001-log-income-expenses/quickstart.md`, including a screen reader check, and time SC-001. *So far (2026-12-23, Linux): all 15 scenarios pass in the real app with real key presses and clicks. Still needed from a person: the screen reader check and the SC-001 time*
- [ ] T073 Confirm the app identifier in `src-tauri/tauri.conf.json` with the project owner, because changing it after release strands saved entries
- [ ] T074 After pushing with the owner's approval, confirm that `.github/workflows/ci.yml` passes on Windows, macOS, and Linux (depends on T008, T069)
- [ ] T075 Ask the project owner to arrange the first-use check with at least 10 people (SC-002), and record the result in `specs/001-log-income-expenses/usability-results.md`. This needs real people and cannot be automated

---

## Dependencies & Execution Order

### Phase Dependencies

```text
Setup → Foundational → US1 → US2 → US3 → US4 → US5 → Polish
```

- **Setup**: T006 and T007 settle the two riskiest unknowns, so finish them before Phase 2.
- **Foundational**: Blocks every story.
- **Polish**: Needs all five stories.

### User Story Dependencies

- **US1**: Needs only the foundation.
- **US2, US3, US4**: Each builds on the form, list, or commands from US1, and none needs the others to work. They edit some of the same files, so one person should take them in order. US3 is tested with income added directly to the database if US2 is not finished.
- **US5**: Builds on US1, and its tests also cover the balance (US3) and dates (US4), so it comes last.

### Within Each User Story

- Tests are written and seen to fail before the code.
- In Rust: validation, then database, then commands. In the frontend: controls, then form or list, then `src/App.tsx`.

## Parallel Examples

```text
Foundation tests:  T009, T010, T011, T012, T013
User Story 1:      T021, T022, T023, T024, T025; then T030, T031, T033 beside the Rust work
User Story 2:      T035, T036, T037
User Story 3:      T041, T042, T043; then T044 beside T045
User Story 4:      T047, T048, T049; then T050 beside T051
User Story 5:      T053, T054, T055, T056, T057; then T061 beside T058
```

## Implementation Strategy

### MVP First

1. Finish Setup and Foundational.
2. Finish User Story 1, then stop and try it. It is already a usable expense log.

### Incremental Delivery

Add one story at a time. At each checkpoint, run all checks and confirm that earlier stories still work.

## Notes

- Commit after each task or small group, when the owner has agreed to commits.
- Amounts and notes must never be written to logs (research.md section 10).
