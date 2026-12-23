# Tasks: Home Page

**Input**: Design documents from `/specs/002-home-page/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Required. Constitution principles V and VI call for tests before code, at unit, integration, and end-to-end level.

**Organization**: Tasks are grouped by user story, so that each story can be built and tested in turn.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to
- "Failing tests" means the tests are run and seen to fail for the expected reason before the code is written
- Rust unit tests sit inside the file they cover; frontend unit tests sit beside it
- In Rust, add only the empty types and functions needed for a new test to compile, so that it fails on its check and other tests still run
- "All checks" means every command under "Automated checks" in `specs/002-home-page/quickstart.md`
- Exact texts, sizes, names, and behavior come from `specs/002-home-page/contracts/ui.md` (FR-027), and every look comes from `Designs/design.md`

## Phase 1: Setup

**Purpose**: A known good starting point. There is nothing to install.

- [X] T001 Run all checks from `specs/002-home-page/quickstart.md` before changing any code, and note the results, so that later failures can be told apart

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Split the current screen into parts that both pages can use. Users see no difference yet.

**⚠️ CRITICAL**: No story can start until this phase is complete

- [X] T002 Write failing tests in `src/entries/EntriesSection.test.tsx` and `src/entries/IncomeExpensePage.test.tsx`: the section's heading and optional button, loading text, failure with "Try again", list when ready, focus target, and the Log button shown only once categories are loaded
- [X] T003 Move the panel with its heading, loading, failure, and list out of `src/App.tsx` into `src/entries/EntriesSection.tsx`. It takes the `section` ref from `src/entries/use-overview.ts` (depends on T002)
- [X] T004 Move the current screen out of `src/App.tsx` into `src/entries/IncomeExpensePage.tsx`, built on `EntriesSection`. The dialogs, `useOverview`, and the notification stay in `src/App.tsx` (depends on T003)
- [X] T005 Run all checks from `specs/002-home-page/quickstart.md`. `src/App.test.tsx` and every file in `tests/e2e/` must pass without being edited (depends on T004)

**Checkpoint**: The app looks and works exactly as before

---

## Phase 3: User Story 1 - See My Money at a Glance (Priority: P1) 🎯 MVP

**Goal**: The app opens on a home page with the Total Balance and the 10 entries added last. A simple header and navigation bar, always shown, keep Income/Expense within reach.

**Independent Test**: With 12 saved entries, open the app and confirm that the home page shows the correct Total Balance and only the 10 most recently added entries, last added first

### Tests for User Story 1

> Write these first and see them fail

- [X] T006 [P] [US1] Add `recentlyAdded` to `tests/fixtures/overview.json`, in a different order from `entries`, and see the shared-example tests fail: `cargo test` for `src-tauri/src/entries/repository.rs`, and `npm run typecheck` for `src/api/commands.test.ts`, which compares only types
- [X] T007 [P] [US1] Write failing integration tests through `get_overview` in `src-tauri/tests/recently_added.rs`: 0, 3, 10, and 12 entries; an entry dated last year comes first; the result does not depend on `limit`; an edit keeps its place; a deletion lets the next one in; the balance covers all entries; the order is the same after reopening
- [X] T008 [P] [US1] Extend `src-tauri/tests/large_history.rs` with failing checks that `recentlyAdded` is right after each change with 10,000 entries, within the existing time limit
- [X] T009 [P] [US1] Write failing tests in `src/entries/EntryRow.test.tsx`, `src/entries/EntryList.test.tsx`, and `src/entries/BalanceCard.test.tsx`: no "Edit" or "Delete" without those actions, an empty message given by the page, a shortened note that keeps its whole text for screen readers, notes in full by default, and "Total Balance" as a label instead of a heading
- [X] T010 [P] [US1] Write failing tests in `src/home/HomePage.test.tsx`: the balance before "Recently added", entries in the given order without actions or "Show more", the empty message with ₱0.00, a negative balance, and no balance while loading or after a failure
- [X] T011 [P] [US1] Write failing tests in `src/navigation/AppHeader.test.tsx`, `src/navigation/NavigationBar.test.tsx`, and `src/components/Button.test.tsx`: the Pocket name and "Income/Expense" as buttons that report the chosen page, exactly one page button with an icon, the navigation landmark named "Main", and the `brand` and `page` variants
- [X] T012 [US1] In `src/App.test.tsx`, make existing tests open Income/Expense first without changing what they expect, except for the app heading. Add failing tests: the app opens on the home page, each page has a level 1 heading and a main landmark with its name, changes appear on the home page, both pages show the same loading and failure, "Try again" on one updates both, and a saved change that cannot be shown says so on both (depends on T006)
- [X] T013 [P] [US1] Add helpers for opening each page to `tests/e2e/support/screen.ts`, and write failing end-to-end tests in `tests/e2e/home-page.e2e.ts` for scenarios 1 to 7 of Story 1. Also check the Total Balance and list after logging, editing, deleting, and restarting (SC-003), that a 500-character note takes 2 lines at home and is in full on Income/Expense, that the bar is on the left beside the page in a wide window, that Income/Expense is within reach at 360 pixels, that all of the home page can be reached by scrolling at 360 by 480 while the header stays in place, and that a notification at 360 pixels appears below the header without covering it
- [X] T014 [US1] Make the other tests in `tests/e2e/*.e2e.ts` open Income/Expense first, after each start or restart of the app. Do not change what they expect, except for the heading in `tests/e2e/smoke.e2e.ts` and the place of the header, now outside the main landmark, in `tests/e2e/responsive.e2e.ts` (depends on T013)

### Implementation for User Story 1

- [X] T015 [US1] Add `recently_added` to `Overview` and read it in the same transaction, by `id` from highest to lowest, in `src-tauri/src/entries/repository.rs`. Follow data-model.md `overview.recentlyAdded` and data-model.md `overview.balanceCentavos` (depends on T006, T007, T008)
- [X] T016 [P] [US1] Add `recentlyAdded` to `Overview` in `src/api/types.ts` and to the default answer in `src/api/mock-commands.ts`, following data-model.md `overview.recentlyAdded` (depends on T006)
- [X] T017 [P] [US1] Make actions optional, take the empty message from the page, and add the option to shorten notes with `line-clamp-2` in `src/entries/EntryRow.tsx` and `src/entries/EntryList.tsx`. Turn the heading into a label in `src/entries/BalanceCard.tsx` (depends on T009)
- [X] T018 [US1] Build `src/home/HomePage.tsx` from `BalanceCard` and `EntriesSection`, scrolling as a whole when the window is too short (depends on T010, T013, T016, T017)
- [X] T019 [P] [US1] Add the `brand` and `page` variants to `src/components/Button.tsx`, and build `src/navigation/AppHeader.tsx` with the Pocket name and `src/navigation/NavigationBar.tsx` with the page button and its two-arrow icon. The bar is beside the page in wide windows. In narrow ones it is above the page, using CSS only, until T037 replaces it (depends on T011, T013)
- [X] T020 [US1] Hold the current page in `src/App.tsx`, following data-model.md `Current page`. Show the header, the bar, and the open page in a main landmark with a level 1 heading for screen readers only. Move the notification to just below the header in `src/components/Notification.tsx`, placed from the area under the header and not with a fixed header height, as `Designs/design.md` now requires (depends on T004, T012, T013, T018, T019)
- [X] T021 [US1] Run all checks from `specs/002-home-page/quickstart.md`, and fix what fails (depends on T013, T014, T015, T020)

**Checkpoint**: The home page works, and everything users could do before is still possible

---

## Phase 4: User Story 2 - Go to Income/Expense and Back (Priority: P2)

**Goal**: Moving between pages is clear for everyone: the open page is marked, focus follows, and the Pocket name shows that it can be chosen

**Independent Test**: From the home page, choose "Income/Expense", log an expense, return to the home page, and confirm that the expense is listed and the Total Balance is lower by its amount

### Tests for User Story 2

> Write these first and see them fail

- [X] T022 [P] [US2] Write failing tests in `src/components/Tooltip.test.tsx`: shown on pointing and on keyboard focus, kept while the pointer is on it, closed with Escape and on leaving, and never the control's only name
- [X] T023 [P] [US2] Write failing tests in `src/components/Button.test.tsx`, `src/navigation/AppHeader.test.tsx`, and `src/navigation/NavigationBar.test.tsx`: the open page's button is solid white and marked as the current page, the Pocket name is marked on the home page but never filled in, its name for screen readers, its highlight, and its tooltip
- [X] T024 [P] [US2] Write failing tests in `src/App.test.tsx`: focus moves to the page area after a page change, choosing the open page changes nothing, a notification stays for its full 5 seconds across a page change, and older entries stay revealed after leaving and returning
- [X] T025 [P] [US2] Write failing end-to-end tests in `tests/e2e/navigation.e2e.ts` for scenarios 1 to 8 of Story 2, including that the header and bar cannot be used while the form or the delete question is open, that each page starts at the top, and that focus and the page's name are right after using only the keyboard

### Implementation for User Story 2

- [X] T026 [P] [US2] Build `src/components/Tooltip.tsx` with `glass-notification`, kept inside the window and clear of the notification (depends on T022)
- [X] T027 [US2] Add the solid white look and the current-page mark to `src/components/Button.tsx`, and use them with the tooltip in `src/navigation/AppHeader.tsx` and `src/navigation/NavigationBar.tsx` (depends on T023, T026)
- [X] T028 [US2] Move focus to the page area and start at the top after a page change in `src/App.tsx`, and do nothing when the open page is chosen (depends on T024, T027)
- [X] T029 [US2] Run all checks from `specs/002-home-page/quickstart.md`, and fix what fails (depends on T025, T028)

**Checkpoint**: Moving between pages is finished. Do not release yet: narrow windows still show the temporary bar above the page

---

## Phase 5: User Story 3 - Collapse and Expand the Navigation Bar (Priority: P3)

**Goal**: One button shrinks the bar to a strip of icons in wide windows, and opens it over the page in narrow ones

**Independent Test**: In a wide window, press the button and confirm that the bar shrinks to icons and the page widens. Press it again and confirm that the full bar returns.

### Tests for User Story 3

> Write these first and see them fail

- [X] T030 [US3] Add a stand-in for `matchMedia` to `src/test-setup.ts`, wide by default, and a helper that changes the window width to `src/test-helpers.ts`
- [X] T031 [P] [US3] Write failing tests in `src/navigation/use-navigation-bar.test.ts` for every change in the navigation bar diagram of data-model.md, including resizing in both directions with the wide choice kept (depends on T030)
- [X] T032 [P] [US3] Write failing tests in `src/components/Button.test.tsx`, `src/navigation/AppHeader.test.tsx`, and `src/navigation/NavigationBar.test.tsx`: the `icon` variant, the button's name with expanded or collapsed, both tooltip texts, an icon strip that keeps the button's name and has a tooltip, no tooltip beside the visible label of the full bar, and a closed bar that is `inert` in narrow windows. In `src/theme.test.ts`, write a failing check for one shared transition of 200 milliseconds that is off when the system asks for less motion (depends on T030)
- [X] T033 [P] [US3] Write failing tests in `src/App.test.tsx`: in a narrow window the bar closes with its button, Escape, a press outside, and any choice of page; the page behind it is `inert`; focus moves to the button only when it was in the bar and the page did not change; one Escape closes both the bar and an open tooltip; and neither the bar's button nor the Pocket name counts as outside, so one press never closes and reopens the bar (depends on T030)
- [X] T034 [US3] Write failing end-to-end tests in `tests/e2e/navigation.e2e.ts` for scenarios 1 to 8 of Story 3, plus resizing across 768 pixels, also while focus is in the bar, the exact widths of 224 and 64 pixels, the 200-millisecond transition, a closed bar that ends up invisible and out of reach, the button staying in the same place in every state, the number of actions in SC-004, and the full bar after a restart. Wait for final states, never for a fixed time

### Implementation for User Story 3

- [X] T035 [P] [US3] Implement `src/navigation/use-navigation-bar.ts`, following data-model.md `Bar expanded in wide windows` and data-model.md `Bar open in narrow windows` (depends on T031)
- [X] T036 [US3] Add the `icon` variant and its attributes to `src/components/Button.tsx`, and the collapse button with its tooltip to `src/navigation/AppHeader.tsx` (depends on T032)
- [X] T037 [US3] Add the shared transition to `src/theme.css`, and the icon strip and the floating bar for narrow windows to `src/navigation/NavigationBar.tsx`. The closed bar is `inert` at once and `invisible` after it has slid out (research.md section 5). Replace the bar above the page from T019 (depends on T032, T034, T036)
- [X] T038 [US3] Connect the bar in `src/App.tsx`: the darkened, `inert` page behind it, Escape, a press outside, closing on any choice of page, and where focus goes (depends on T033, T035, T037)
- [X] T039 [US3] Run all checks from `specs/002-home-page/quickstart.md`, and fix what fails (depends on T034, T038)

**Checkpoint**: All three stories work. They are released together, after the final checks

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Checks that span every story. Any bug found gets a failing test before its fix

- [X] T040 [P] Extend `tests/e2e/responsive.e2e.ts` to both pages with every form of the bar at 360, 768, and 1000 pixels wide and at 360 by 480: no sideways scrolling, clipping, or unintended overlap, with tooltips, notifications, and the largest possible balance included
- [X] T041 [P] Extend `tests/e2e/accessibility.e2e.ts`: WCAG 2.1 AA on both pages with every form of the bar, tab order, heading levels, and the hierarchy checks in FR-023 (text sizes, dimmer or smaller secondary text, and only the open page's button solid white)
- [X] T042 [P] Extend `tests/e2e/large-history.e2e.ts` with 10,000 entries: the home page within 1 second of being opened from Income/Expense, and the time from starting the app until the balance is shown (SC-002). Let `POCKET_E2E_APP` choose the app to run in `tests/e2e/support/paths.ts`. Require the start to take under 2 seconds only when it is set, and otherwise just report the time
- [X] T043 [P] Add the page button, the Pocket name's highlight, and tooltips to the contrast checks in `src/theme.test.ts`, where they use pairs of colors not yet covered
- [X] T044 [P] Search the text users see in `src/` and `src-tauri/src/` for "transaction", and change any to "entry" or "entries" (FR-026)
- [X] T045 [P] Describe the home page and navigation bar in `README.md`, and correct what no longer holds, such as the first screen and the app heading, in `specs/001-log-income-expenses/contracts/ui.md` and `specs/001-log-income-expenses/quickstart.md`
- [X] T046 Compare screenshots of both pages, with every form of the bar, against every row under "Design rules" in `specs/002-home-page/contracts/ui.md`, and fix each difference
- [X] T047 Review all changed code against every principle in `.specify/memory/constitution.md`, and fix or document each exception
- [ ] T048 Run all checks one last time, then the start time and every scenario in `specs/002-home-page/quickstart.md`. The screen reader check and the system settings for reduced motion and transparency may need a person (depends on T040 to T047)
- [ ] T049 After pushing with the owner's approval, confirm that `.github/workflows/ci.yml` passes on Windows, macOS, and Linux (depends on T048)
- [ ] T050 Ask the project owner to arrange the check with at least 10 people who have not used the app (SC-005), telling them only the goals, and record the result in `specs/002-home-page/usability-results.md`. This needs real people and cannot be automated

---

## Dependencies & Execution Order

### Phase Dependencies

```text
Setup → Foundational → US1 → US2 → US3 → Polish
```

- **Foundational**: Blocks every story, and must not change what users see.
- **Polish**: Needs all three stories.

### User Story Dependencies

- **US1**: Needs only the foundation. It includes a plain way to change page, because Income/Expense would otherwise be out of reach.
- **US2**: Builds on the header and bar from US1.
- **US3**: Builds on the bar from US1, and on the tooltip and solid white button from US2.

The stories edit some of the same files, so take them in order. Release all three together.

### Within Each User Story

- Tests are written and seen to fail before the code.
- Rust before the frontend. In the frontend: shared components, then the page or bar, then `src/App.tsx`.
- End-to-end tests open real windows and share one data folder, so never run two at once.

## Parallel Examples

```text
User Story 1:  T006, T007, T008, T009, T010, T011, T013; then T016, T017, T019 beside T015
User Story 2:  T022, T023, T024, T025; then T026
User Story 3:  T031, T032, T033 after T030; then T035 beside T036
Polish:        T040, T041, T042, T043, T044, T045 (write together, run end-to-end tests one at a time)
```

## Implementation Strategy

### MVP First

1. Finish Setup and Foundational.
2. Finish User Story 1, then stop and try it. The app opens on the balance and recent entries, and Income/Expense is one press away.

### Incremental Delivery

Build one story at a time. At each checkpoint, run all checks and confirm that earlier stories still work. Release after the third story and the final checks.

## Notes

- Commit after each task or small group, when the owner has agreed to commits.
- There are two agreed exceptions to `Designs/design.md`: shortened notes on the home page, and no visible page headings (plan.md, Complexity Tracking).
- Amounts and notes must never be written to logs.
