# Tasks: Edit Account Balances

**Input**: Design documents from `/specs/004-edit-account-balance/`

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
- "All checks" means every command under "Automated checks" in `specs/004-edit-account-balance/quickstart.md`
- Exact texts and behavior come from `specs/004-edit-account-balance/contracts/ui.md`, exact error messages from `specs/004-edit-account-balance/contracts/tauri-commands.md`, and every look from `Designs/design.md`
- A field written as `Balance adjustment.amount_centavos`, `Edited account.Balance`, or `Any entry.Type` is defined under that name in `specs/004-edit-account-balance/data-model.md`
- End-to-end tests open real windows. Close each window before opening the next, and never run two at once

## Phase 1: Setup

**Purpose**: A known good starting point. There is nothing to install.

- [ ] T001 Run all checks from `specs/004-edit-account-balance/quickstart.md` before changing any code, and note the results, so that later failures can be told apart

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The database, Rust, and the lists know balance adjustments. Nothing in the app can make one yet, so users see no difference.

**⚠️ CRITICAL**: Stories 1 and 3 cannot start until this phase is complete

### Tests for the foundation

> Write these first and see them fail

- [ ] T002 [P] Extend `src-tauri/tests/migration.rs` with failing tests on databases made by hand with the SQL of migration steps 1 and 2 and `user_version` 2. With none, one, and 10,000 rows of income, expenses, and transfers in several accounts: every value and ID stays the same, every balance stays the same, no adjustment is added, and an ID that was deleted before is not used again. When the step fails, such as because a table `new_entries` already exists, every command that uses the database returns `storage`, nothing has changed, and it works once the cause is gone. When a second process is killed at different moments during the step, opening the database again gives every row unchanged. Databases from step 1 still end up in "Cash" as before, and one from a newer version is still refused
- [ ] T003 [P] Extend `src-tauri/tests/database.rs` with failing checks that the table accepts adjustments of 1, of -1, and of more than ₱999,999,999.99 in either direction, and refuses each that breaks a rule of `Balance adjustment.amount_centavos`, `Balance adjustment.to_account_id`, `Balance adjustment.category`, `Balance adjustment.note`, or `Balance adjustment.account_id` in data-model.md. Income, expenses, and transfers of zero, below zero, or above the limit are still refused
- [ ] T004 [P] Add `tests/fixtures/adjustment.json` with a difference below zero. Write failing shared-example tests for it in `src-tauri/src/entries/model.rs`, together with unit tests that an adjustment changes the balance of its own account by its amount and of no other. Check the same file in `src/api/commands.test.ts`, and see `npm run typecheck` fail
- [ ] T005 [P] Write failing unit tests in `src-tauri/src/accounts/model.rs` for every form of the `inUse` message: with and without adjustments, each kind alone, two kinds, all three, and one or several of each
- [ ] T006 [P] Write failing unit tests in `src-tauri/src/entries/validation.rs`: a new entry with the type `adjustment`, an edit into one, and an edit of a saved one are all refused with the message for `entryType`
- [ ] T007 Add a helper to `src-tauri/tests/common/mod.rs` that adds an adjustment straight to the database. With it, write failing integration tests in the new `src-tauri/tests/balance_adjustments.rs`: balances and the Total Balance include adjustments; both lists of `get_overview` hold them in the right order, and `limit`, `hasMore`, and the 10 in `recentlyAdded` count them; the limit of an expense and a transfer uses the balance with them; `update_entry` refuses one and changes nothing; `delete_entry` removes one and changes the balance back, also below zero; an account that only adjustments use is not deleted until they are, with the right message; everything is the same after a restart
- [ ] T008 [P] Write failing tests in `src/format/peso.test.ts` for a difference with its sign, such as "+₱150.00" and "-₱150.00", and in `src/entries/EntryRow.test.tsx` for an adjustment up and down: the account's name, the label, the signed difference in the normal text color, its own icon, the date and time, "Delete" with its accessible name, and no "Edit" even when editing is offered

### Implementation of the foundation

- [ ] T009 Add migration step 3 to `src-tauri/src/database.rs` as tried in `specs/004-edit-account-balance/research.md` section 2, with `CHECK` rules for `Balance adjustment.entry_type`, `Balance adjustment.amount_centavos`, `Balance adjustment.to_account_id`, `Balance adjustment.category`, and `Balance adjustment.note` as defined in data-model.md, and the foreign key for `Balance adjustment.account_id` as defined in data-model.md. Do not change steps 1 and 2 (depends on T002, T003)
- [ ] T010 [P] Move the reading and writing of pesos from `src-tauri/src/entries/validation.rs` to the new `src-tauri/src/pesos.rs`, with its tests, and add the module to `src-tauri/src/lib.rs`. Limits and messages stay with the entries. Existing tests must pass unchanged
- [ ] T011 Add the type `adjustment` and its kind to `src-tauri/src/entries/model.rs`, so that it sends and changes balances as in `specs/004-edit-account-balance/contracts/tauri-commands.md` (depends on T004)
- [ ] T012 Read adjustments in `src-tauri/src/entries/repository.rs`, and move adding a row into a function that can be used inside another transaction (depends on T009, T011)
- [ ] T013 Refuse to make or edit an adjustment as an entry in `src-tauri/src/entries/validation.rs`, following `Any entry.Type` as defined in data-model.md (depends on T006, T010, T011)
- [ ] T014 Include adjustments in the balance and count them separately in `src-tauri/src/accounts/repository.rs`, and write the messages in `src-tauri/src/accounts/model.rs`. See all Rust tests pass (depends on T005, T007, T012)
- [ ] T015 Add `BalanceAdjustment` and the narrower type of `EntryInput` to `src/api/types.ts`, and an example adjustment to `src/test-helpers.ts`. Make the entry form and its dialog accept only what can be edited, and change `src/entries/DeleteEntryDialog.tsx`, `src/entries/NotifiedAmount.tsx`, `src/entries/EntryList.tsx`, and `src/App.tsx` only as far as `npm run typecheck` needs (depends on T004)
- [ ] T016 Add the signed difference to `src/format/peso.ts`, and show adjustments in `src/entries/EntryRow.tsx` with the label from `src/entries/describe-entry.ts`. Then run all checks and fix what fails (depends on T008, T013, T014, T015)

**Checkpoint**: All checks pass. The app looks the same as before, and a database with an adjustment added by hand is shown correctly

---

## Phase 3: User Story 1 - Correct the Balance of an Account (Priority: P1) 🎯 MVP

**Goal**: Users can change the balance of an account in its edit form.

**Independent Test**: With "Wallet" at ₱500.00 and "GCash" at ₱1,000.00, edit "Wallet" to 350, and confirm that it has ₱350.00, "GCash" still has ₱1,000.00, and the Total Balance is ₱1,350.00, including after a restart.

### Tests for User Story 1

> Write these first and see them fail

- [ ] T017 [P] [US1] Write failing unit tests in `src-tauri/src/pesos.rs` for reading a minus sign, and in `src-tauri/src/accounts/validation.rs` for `Edited account.Balance` as defined in data-model.md: 0, 0.01, and the highest are accepted; each message appears for a missing, negative, malformed, and too large balance, with a wrong name and type reported at the same time; the same amount in another form, such as "500" for 500.00, is not a change; an unchanged negative or too large balance is accepted, but any other one below zero or above the limit is not
- [ ] T018 [P] [US1] Add `tests/fixtures/account-edit-input.json`, and the field `accountBalance` to `tests/fixtures/validation-error.json`. Write failing checks of them in `src-tauri/src/accounts/model.rs`, `src-tauri/src/error.rs`, and `src/api/commands.test.ts`
- [ ] T019 [US1] Let `update_account` in `src-tauri/tests/common/mod.rs` send a balance, and keep existing callers in `src-tauri/tests/*.rs` on the unchanged one. Write failing integration tests in `src-tauri/tests/balance_adjustments.rs`: a balance changed up, down, and to zero gives exactly that balance, one adjustment with the right `Balance adjustment.amount_centavos` and `Balance adjustment.occurred_at` (data-model.md), the right Total Balance, and no change to other accounts; a new name with the same balance adds none; a refused balance changes neither name, type, nor balance; a balance that cannot be stored gives `storage` and leaves all three as they were; with two windows, an unchanged amount keeps the change of the other window, also when it was typed again, and a different one wins, without an adjustment of zero; an account that is gone gives `notFound`; `create_account` with a balance still starts at ₱0.00; all of it is the same after a restart (depends on T018)
- [ ] T020 [US1] Extend `src-tauri/tests/interruption.rs` with a failing test that changes name, type, and balance together and is stopped at different moments: all three have changed, with one adjustment, or none has (FR-006) (depends on T019)
- [ ] T021 [US1] Extend the 1,000 random changes in `src-tauri/tests/transfers.rs` with changed balances and deleted adjustments, and compare every balance with the separate calculation after each and after a restart (SC-003) (depends on T019)
- [ ] T022 [P] [US1] Write failing tests in `src/format/peso.test.ts` for a negative balance in a field, such as "-30.00" and "-0.01", and in `src/accounts/AccountForm.test.tsx` and `src/accounts/AccountFormDialog.test.tsx`: the balance only when editing, its start value above, at, and below zero, its explanation, its message and when that goes away, commas while typing, a minus sign that stays, a refused paste, what is sent when saving, and the question before discarding a changed balance
- [ ] T023 [US1] Write failing tests in `src/App.test.tsx`: saving a balance updates the Accounts page, the home page, and the Total Balance; the notification shows the new balance in the normal text color only when it differs from the one that the form opened with (FR-008); after a refusal the form keeps every value and moves focus to the balance (depends on T018)
- [ ] T024 [US1] Add helpers for editing an account to `tests/e2e/support/screen.ts`. Write failing end-to-end tests in the new `tests/e2e/edit-balance.e2e.ts`: the independent test above with a restart; -50, an empty balance, and an amount that is too large are refused with their messages and change nothing; ₱0.00 is accepted; renaming an account with a negative balance keeps it; the form for a new account has no balance

### Implementation for User Story 1

- [ ] T025 [US1] Add `accountBalance` to `src-tauri/src/error.rs`, `AccountEdit` to `src-tauri/src/accounts/model.rs`, a minus sign to the reading in `src-tauri/src/pesos.rs`, and the rules of `Edited account.Balance` from data-model.md to `src-tauri/src/accounts/validation.rs` (depends on T017, T018)
- [ ] T026 [US1] Save the name, type, and adjustment in one transaction in `src-tauri/src/accounts/repository.rs`, with `Balance adjustment.account_id` set to the edited account, `Balance adjustment.amount_centavos` taken from the balance saved at that moment, and `Balance adjustment.occurred_at` from the time of saving, all three as defined in data-model.md. Pass the time and `AccountEdit` on in `src-tauri/src/commands.rs`. See all Rust tests pass (depends on T019, T020, T021, T025)
- [ ] T027 [US1] Add `AccountEdit` and `accountBalance` to `src/api/types.ts`, and use them in `src/api/commands.ts` and `src/api/mock-commands.ts` (depends on T018)
- [ ] T028 [P] [US1] Write a negative balance for a field in `src/format/peso.ts` (depends on T022)
- [ ] T029 [US1] Add the balance to `src/accounts/AccountForm.tsx` with the shared `AmountField`, and pass it on in `src/accounts/AccountFormDialog.tsx` (depends on T022, T027, T028)
- [ ] T030 [US1] Save it and confirm a changed balance in `src/App.tsx`. A new account still sends only a name and type, because `New account.Balance` cannot be given, as defined in data-model.md (depends on T023, T029)
- [ ] T031 [US1] Run all checks, including `tests/e2e/edit-balance.e2e.ts`, and fix what fails (depends on T024, T026, T030)

**Checkpoint**: A balance can be corrected on the Accounts page, and every change is listed

---

## Phase 4: User Story 2 - Go to an Account from the Home Page (Priority: P2)

**Goal**: Pressing a card opens the Accounts page with keyboard focus on that account, and no form.

**Independent Test**: With two accounts, press the card of the second on the home page, and confirm that the Accounts page is open without a form, and that the second account has keyboard focus.

### Tests for User Story 2

> Write these first and see them fail

- [ ] T032 [P] [US2] Write failing tests in `src/components/Button.test.tsx` for the variant of a whole card, and that all other variants keep their classes
- [ ] T033 [P] [US2] Change `src/accounts/AccountCards.test.tsx` and `src/home/HomePage.test.tsx`, which today expect no buttons, into failing tests: each card is one button in a list item, with the accessible name from the UI contract, and passes on its account; the arrangement of 1 to 4 cards and "See more" stay the same; the Total Balance has no button and cannot have focus
- [ ] T034 [P] [US2] Write failing tests in `src/accounts/AccountsPage.test.tsx` and `src/accounts/AccountRow.test.tsx`: only the row of the account at which the page was opened can have focus, only from code, with its accessible name and a visible outline for any focus. Without such an account, no row can
- [ ] T035 [US2] Write failing tests in `src/App.test.tsx`: pressing a card with the mouse, Enter, and Space opens the Accounts page without a dialog, marks its button, and puts focus on that row; one Tab goes to its "Edit"; "See more" and the navigation bar put focus on the page instead, also after a card was used before; an account that is gone puts focus on the page; "Try again" on the Accounts page does not move focus back to the row
- [ ] T036 [US2] Write failing end-to-end tests in `tests/e2e/edit-balance.e2e.ts`: after a mouse press on the second card, its row has focus with a visible, unclipped outline and no form is open, then Tab and Enter open its form; in a window of 360 by 480 pixels, the fourth of 7 accounts is scrolled into view; pressing the Total Balance does nothing. Change the tab order of the home page in `tests/e2e/accessibility.e2e.ts`

### Implementation for User Story 2

- [ ] T037 [US2] Add the variant to `src/components/Button.tsx`, and move the padding and corners that a card does not share to the variants that need them (depends on T032)
- [ ] T038 [P] [US2] Let `src/components/Balance.tsx` be inside a button without looking different, and check its other uses in `src/accounts/AccountRow.tsx` and `src/entries/BalanceCard.tsx` (depends on T033)
- [ ] T039 [US2] Make each card a button in `src/accounts/AccountCards.tsx`, and pass on which was pressed in `src/home/HomePage.tsx` (depends on T033, T037, T038)
- [ ] T040 [P] [US2] Let one row receive focus in `src/components/ListRow.tsx`, `src/accounts/AccountRow.tsx`, and `src/accounts/AccountsPage.tsx` (depends on T034)
- [ ] T041 [US2] Open the Accounts page at an account in `src/App.tsx`, in the same way in which `choosePage` moves focus, and forget the account when a page is chosen in any other way (depends on T035, T039, T040)
- [ ] T042 [US2] Run all checks, including `tests/e2e/edit-balance.e2e.ts` and `tests/e2e/accessibility.e2e.ts`, and fix what fails (depends on T036, T041)

**Checkpoint**: Stories 1 and 2 work together: from a card to its form with Tab and Enter

---

## Phase 5: User Story 3 - See and Undo Balance Adjustments (Priority: P3)

**Goal**: Users can see each adjustment and delete it to undo it.

**Independent Test**: Change "Wallet" from ₱500.00 to ₱350.00, confirm that a balance adjustment of -₱150.00 is listed, delete it, and confirm that "Wallet" has ₱500.00 again.

### Tests for User Story 3

> Write these first and see them fail

- [ ] T043 [P] [US3] Write failing tests for adjustments up and down in `src/entries/DeleteEntryDialog.test.tsx`: the question, the difference, the account, the date and time, and both buttons; and in `src/entries/NotifiedAmount.test.tsx`: the label, the signed difference in the normal text color, and the account
- [ ] T044 [P] [US3] Write failing tests in `src/entries/EntryList.test.tsx`, `src/entries/IncomeExpensePage.test.tsx`, and `src/home/HomePage.test.tsx`: adjustments are listed between entries and transfers on both pages, with "Delete" only on Income/Expense and "Edit" on neither. Those that already pass since T016 are noted
- [ ] T045 [US3] Write failing tests in `src/App.test.tsx`: deleting an adjustment asks first, updates both lists, the account, and the Total Balance, and is confirmed by a notification; one that is gone gives its message and updates the list; an account that adjustments use shows the explanation instead of the question
- [ ] T046 [US3] Write failing end-to-end tests in `tests/e2e/edit-balance.e2e.ts`: the independent test above, on both pages; deleting an adjustment whose money was spent leaves a negative balance; an account that only an adjustment uses cannot be deleted until that is deleted

### Implementation for User Story 3

- [ ] T047 [US3] Describe an adjustment in `src/entries/describe-entry.ts`, and use it in `src/entries/DeleteEntryDialog.tsx` and `src/entries/NotifiedAmount.tsx` (depends on T043)
- [ ] T048 [US3] In `src/App.tsx`, open the question for an adjustment from "Delete" in the list, delete it, update everything on screen, and confirm it with the notification from T047. In `src/entries/EntryList.tsx`, offer "Delete" for adjustments but never "Edit". What T015 and T016 already did needs no change (depends on T044, T045, T047)
- [ ] T049 [US3] Run all checks, including `tests/e2e/edit-balance.e2e.ts`, and fix what fails (depends on T046, T048)

**Checkpoint**: All three stories work

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Checks that span every story. Any bug found gets a failing test before its fix

- [ ] T050 [P] Extend `tests/e2e/responsive.e2e.ts` at the existing sizes, with 7 accounts, the longest name, and the largest balances: the edit form with its explanation and every balance message, the row with focus and its outline, and the largest adjustment in both lists, its question, and its notification. Nothing scrolls sideways, is clipped, or overlaps
- [ ] T051 [P] Extend `tests/e2e/accessibility.e2e.ts`: WCAG 2.1 AA for the cards as buttons, the row with focus, the edit form with a balance error, an adjustment in both lists, and its question; and steps 4, 7, 8, and 10 of the quickstart with only the keyboard
- [ ] T052 [P] Extend `src-tauri/tests/large_history.rs` with a changed balance and a deleted adjustment: both are in all balances within 1 second with 10,000 entries, 1,000 transfers, and 20 accounts. In `tests/e2e/large-history.e2e.ts`, time both on screen as well, in the same way as other changes and within 1 second, and check that the start still meets its limits with the new migration step (SC-006)
- [ ] T053 [P] Add a card while it is pointed at to the contrast checks in `src/theme.test.ts`, where that pair of colors is not yet covered
- [ ] T054 [P] Describe the feature in `README.md` and under "New" in `CHANGELOG.md`: change a balance directly, what an adjustment is, and that a card opens its account
- [ ] T055 [P] Point here from what no longer holds in `specs/003-manage-accounts/spec.md`, `specs/003-manage-accounts/data-model.md`, `specs/003-manage-accounts/contracts/ui.md`, and `specs/003-manage-accounts/contracts/tauri-commands.md`
- [ ] T056 Compare screenshots of the home page, the Accounts page with focus on a row, the edit form with an error, both lists, the question, and the notifications, at 1000 by 760 and 360 by 640 pixels, against every row under "Design rules" in `specs/004-edit-account-balance/contracts/ui.md` and every rule in `Designs/design.md`, and fix each difference (depends on T050, T051)
- [ ] T057 Review all changed code against every principle in `.specify/memory/constitution.md`, and fix or document each exception
- [ ] T058 Run all checks one last time, then every scenario and "Existing data" in `specs/004-edit-account-balance/quickstart.md`. Hearing it with a screen reader may need a person (depends on T050 to T057)
- [ ] T059 After pushing with the owner's approval, confirm that `.github/workflows/ci.yml` passes on Windows, macOS, and Linux (depends on T058)
- [ ] T060 Ask the project owner to arrange the check with at least 10 people who have not used the feature, telling them only what to achieve (SC-001), and record the result in `specs/004-edit-account-balance/usability-results.md`. This needs real people and cannot be automated

---

## Dependencies & Execution Order

### Phase Dependencies

```text
Setup → Foundational → US1 → US2 → US3 → Polish
```

- **Foundational**: Blocks US1 and US3, and must not change what users see.
- **Polish**: Needs all three stories.

### User Story Dependencies

- **US1**: Needs only the foundation.
- **US2**: Needs neither the foundation nor US1. The form that it leads to just has no balance yet without US1.
- **US3**: Needs only the foundation when its tests add an adjustment straight to the database. Its end-to-end test uses the form from US1.

The stories edit some of the same files, above all `src/App.tsx`, `src/App.test.tsx`, and `tests/e2e/edit-balance.e2e.ts`, so take
them in order.

### Within Each User Story

- Tests are written and seen to fail before the code.
- Fixtures first, then Rust, then the frontend. In the frontend: types, shared components, the page or form, then `src/App.tsx`.

## Parallel Examples

```text
Foundation:    T002, T003, T004, T005, T006, T008; then T010 beside T009 and T011
User Story 1:  T017, T018, T022; then T020 beside T021, and T028 beside T025 and T027
User Story 2:  T032, T033, T034; then T038 beside T037, and T040 beside T039
User Story 3:  T043, T044
Polish:        T050 to T055 (write together, run end-to-end tests one at a time)
```

## Implementation Strategy

### MVP First

1. Finish Setup and Foundational.
2. Finish User Story 1, then stop and try it with a separate data folder. A balance can be corrected.

This already gives users what the feature is for. Until User Story 3, deleting an adjustment works, but its question and
notification are not finished, so do not release it alone.

### Incremental Delivery

Build one story at a time. At each checkpoint, run all checks and confirm that earlier stories still work. Release after the
third story and the final checks, together with accounts and transfers (003), so that users change their database only once.

## Notes

- Commit after each task or small group, when the owner has agreed to commits.
- Try the app only with a separate `POCKET_DATA_DIR` until the feature is released, never with real entries.
- The two agreed exceptions to `Designs/design.md` from 003 still apply. There are no new ones.
- Account names, amounts, and notes must never be written to logs.
