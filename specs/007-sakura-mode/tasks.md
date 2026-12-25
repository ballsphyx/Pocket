# Tasks: Sakura Mode

**Input**: Design documents from `/specs/007-sakura-mode/`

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
- "All checks" means every command under "Automated checks" in `specs/007-sakura-mode/quickstart.md`
- Exact texts and behavior come from `specs/007-sakura-mode/contracts/ui.md`, commands and types from `specs/007-sakura-mode/contracts/tauri-commands.md`, and every color from `specs/007-sakura-mode/contracts/design-rules.md`
- `Theme choice.id` and `Theme choice.theme` are defined under "Theme choice" in `specs/007-sakura-mode/data-model.md`
- End-to-end tests open real windows. Close each window before opening the next, and never run two at once
- Use a separate `POCKET_DATA_DIR` for every manual try. Once T026 is done, opening real data makes it unreadable for versions and branches without this feature

## Phase 1: Setup

**Purpose**: Approved design rules and a known good starting point. There is nothing to install.

- [X] T001 Get the project owner's approval of `specs/007-sakura-mode/contracts/design-rules.md`, with its colors, and set its status to approved. If the owner wants other colors, calculate their contrast and hue again as in `specs/007-sakura-mode/research.md` section 4 first. **No rule or code changes before this** (FR-018)
- [X] T002 Change `Designs/design.md` as approved, and set the version in `.specify/memory/constitution.md` to 1.13.0 with the date of the change. When this is committed, the message gives the reason, as the constitution requires (depends on T001)
- [X] T003 Run all checks from `specs/007-sakura-mode/quickstart.md` before changing any code. Note the results, so that later failures can be told apart. This also covers the last change of the loans on the home page, which was not tested yet

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Controls get a color of their own, `accent`, with the same value as before. Users see no difference.

**⚠️ CRITICAL**: No story can start until this phase is complete

### Tests for the foundation

> Write these first and see them fail

- [X] T004 [P] In `src/theme.test.ts`, write failing checks that `accent` equals `ink` and `accent-hover` is `#d4d4d4` in the standard theme (FR-012). Use `accent` in place of `ink` in the existing checks of the selected option, focus, switches, filled bars, and solid buttons, and keep `ink` for text
- [X] T005 [P] Change the tests that expect `bg-ink` on main buttons, the open page, selected options, switches, and filled bars to expect `bg-accent`, and see them fail: `src/components/{Button,ChoiceSwitch,ToggleSwitch,UsageBar}.test.tsx`, `src/navigation/NavigationBar.test.tsx`, `src/accounts/{AccountCards,AccountsPage}.test.tsx`, `src/budgets/{BudgetOverview,BudgetPage}.test.tsx`, `src/entries/IncomeExpensePage.test.tsx`, `src/home/HomePage.test.tsx`, and `src/loans/{LoanDetailsView,LoanOverview,LoansPage}.test.tsx`. Checks that a button is *not* `bg-ink` pass at once, so change them with care: they would otherwise check nothing

### Implementation of the foundation

- [X] T006 In `src/theme.css`, add `--color-accent` and replace `--color-ink-hover` with `--color-accent-hover`, with the values from the contract. Use `accent` for the focus outline and for the part of a date that is being typed (depends on T004)
- [X] T007 Use `accent` for the fills, selection, and focus in `src/components/Button.tsx`, `src/components/ChoiceSwitch.tsx`, `src/components/ToggleSwitch.tsx`, `src/components/ListRow.tsx`, and `src/components/UsageBar.tsx`, and for the lines of `src/components/PocketMark.tsx` and the arrow in `src/components/SelectField.tsx`. Text, also that of the red buttons, stays `ink`. Afterwards, no `bg-ink`, `border-ink`, `outline-ink`, `stroke-ink`, or `ink-hover` is left in `src/` (depends on T005, T006)
- [X] T008 Run `npm run typecheck`, `npm test`, and `npm run test:e2e`, and compare with the results noted in T003 for `specs/007-sakura-mode/quickstart.md` (depends on T007)

**Checkpoint**: The app looks exactly the same as before

---

## Phase 3: User Story 1 - Switch to Black and Pink (Priority: P1) 🎯 MVP

**Goal**: The toggle at the bottom of the full bar switches the whole app between both themes. The choice is not remembered yet.

**Independent Test**: In a wide window, turn on "Sakura Mode" and open every page, a form, and a delete question. All are black and pink and readable. Turn it off, and everything looks as before.

### Tests for User Story 1

- [X] T009 [P] [US1] In `src/theme.test.ts`, read the colors of either theme, and run every contrast check for both. Write failing checks that each color of the standard theme has a Sakura value or is on a list of those that stay the same; that `canvas` is the same in both; that in the Sakura theme every color without a meaning is neutral or tinted pink; that `danger` differs in hue by at least 35 degrees (OKLCH) from `accent`, `accent-hover`, `ink`, `faded`, and `outline`; and that no transition names a color. The check for neutral colors stays for the standard theme only
- [X] T010 [P] [US1] Write failing tests in `src/components/ToggleSwitch.test.tsx` for an optional icon before the label, which screen readers do not get, and that a switch without one is as before
- [X] T011 [P] [US1] Write failing tests in the new `src/theme/use-theme.test.ts`: it starts with the given theme, marks the root element with it, and switches both together, in both directions
- [X] T012 [P] [US1] Write failing tests in the new `src/theme/SakuraToggle.test.tsx`: a switch named "Sakura Mode", off and on, by mouse, Space, and Enter, with focus kept; the outlined and the filled blossom; and no solid background when on
- [X] T013 [US1] Write failing tests in `src/navigation/NavigationBar.test.tsx` that the toggle is in the navigation after all page buttons, and in `src/App.test.tsx` that using it changes the theme on every page and nothing else: same page, form of the bar, and open loan, no notification, and no command except for saving; and that it is out of reach while a form is open (depends on T011, T012)
- [X] T014 [US1] Write failing end-to-end tests in the new `tests/e2e/sakura-mode.e2e.ts`, with a helper for the toggle in `tests/e2e/support/screen.ts`: on every page, in a form, a delete question, and a notification, no element has a color that only the other theme has; income stays green and errors red; the scroll position stays; and turning it off gives every element the computed colors it had before

### Implementation for User Story 1

- [X] T015 [US1] Add the Sakura values from the contract to `src/theme.css` for a root element marked with `data-theme="sakura"` (depends on T009)
- [X] T016 [P] [US1] Add the optional icon to `src/components/ToggleSwitch.tsx` (depends on T010)
- [X] T017 [P] [US1] Add the type `Theme` to `src/api/types.ts` and write `src/theme/use-theme.ts`, which marks the root element before the browser draws, so that the toggle and all colors change in the same frame (depends on T011)
- [X] T018 [US1] Draw the blossom with lines on a square of 16 by 16, like the icons of the pages, and write `src/theme/SakuraToggle.tsx` with `ToggleSwitch` and `LineIcon` (depends on T012, T016)
- [X] T019 [US1] Put the toggle at the bottom of `src/navigation/NavigationBar.tsx`, in a container of its own that slides with the bar, and connect it in `src/App.tsx` with a first theme that is `standard` unless given. The strip does not have it yet (T037). Using it must not call `close` of the bar (depends on T013, T017, T018)
- [X] T020 [US1] Run all checks from `specs/007-sakura-mode/quickstart.md`, and do its manual scenarios 1 to 4 and 8 (depends on T014, T015, T019)

**Checkpoint**: Both themes work in the whole app until it is closed

---

## Phase 4: User Story 2 - Keep My Theme (Priority: P2)

**Goal**: Pocket opens in the theme that was chosen last, from the first moment.

**Independent Test**: Turn on "Sakura Mode", close the app, and open it again. It is black and pink from the first moment, and the toggle is on. Do the same after turning it off.

### Tests for User Story 2

- [X] T021 [P] [US2] Extend `src-tauri/tests/migration.rs` and `src-tauri/tests/interruption.rs` with failing tests on a database with `user_version` 5 that has entries, accounts, budgets, and loans: every value stays the same, there is no theme choice, and a failed or stopped step leaves version 5 unchanged. Raise the latest version to 6
- [X] T022 [P] [US2] Write failing checks in `src-tauri/tests/database.rs` that the new table refuses every value that breaks the rules in data-model.md for `Theme choice.id` and `Theme choice.theme`, and a second row
- [X] T023 [P] [US2] Add calls of `get_theme` and `set_theme` to `src-tauri/tests/common/mod.rs`, and write failing integration tests in the new `src-tauri/tests/theme.rs`: `standard` without a choice; each theme saved, read, and still there after reopening; saving the same one twice; an unknown theme is refused and changes nothing; a database that cannot be opened gives `storage` for both and stays as it is; and no entry, account, budget, or loan changes
- [X] T024 [P] [US2] Extend `src/theme/use-theme.test.ts` with failing tests: the theme changes before saving is done; only one command runs at a time, and after it only the latest choice is sent; nothing is sent when that is already saved; and a failure keeps the theme, is reported, and goes away after the next save that works
- [X] T025 [P] [US2] Write failing tests in the new `src/start-app.test.tsx`: nothing is drawn and no other command runs before the theme is known; the root element is marked before the app is drawn; the toggle fits the theme; and an error starts the standard theme. In `src/theme.test.ts`, check that the lights of the page need a marked root element

### Implementation for User Story 2

- [X] T026 [US2] Add migration step 6 to `src-tauri/src/database.rs`: the table `preferences` with the rules that data-model.md defines for `Theme choice.id` and `Theme choice.theme` (depends on T021, T022)
- [X] T027 [US2] Write the two themes, `read_theme`, and `save_theme` in the new `src-tauri/src/theme.rs`, with `Theme choice.theme` as defined in data-model.md. Add `get_theme` and `set_theme` to `src-tauri/src/commands.rs` and `src-tauri/src/lib.rs`, and see all Rust tests pass (depends on T023, T026)
- [X] T028 [P] [US2] Add both commands to `src/api/commands.ts`, and default answers to `src/api/mock-commands.ts`
- [X] T029 [US2] Save in order in `src/theme/use-theme.ts`, as in `specs/007-sakura-mode/research.md` section 6 (depends on T024, T028)
- [X] T030 [US2] Write `src/start-app.tsx`, let `src/main.tsx` only call it, and draw the lights in `src/theme.css` only for a marked root element (depends on T025, T028)
- [X] T031 [US2] Write failing tests in `src/theme/SakuraToggle.test.tsx` and `src/App.test.tsx` for the message above the toggle when saving fails: its exact text, announced, connected to the toggle as its description, still there after changing page, and gone after a later save that works. Then add it to `src/theme/SakuraToggle.tsx` with the shared `ErrorMessage` (depends on T029)
- [X] T032 [US2] Drop the new table too in the helpers of `tests/e2e/support/app.ts` that go back to an older database, and extend `tests/e2e/upgrade.e2e.ts`: older data opens in the standard theme, unchanged (depends on T027)
- [X] T033 [US2] Extend `tests/e2e/sakura-mode.e2e.ts`: each theme is there after a restart with the toggle to match; after 9 quick presses, the last choice is; and with a trigger that refuses the change, as in `specs/007-sakura-mode/quickstart.md`, the theme switches and the message appears, and goes away once saving works (depends on T030, T031, T032)
- [X] T034 [US2] Run all checks from `specs/007-sakura-mode/quickstart.md`, and do its manual scenarios 5 and 10 and "When the choice cannot be saved" in the full bar. Look at the start of the app for a flash of the other theme (depends on T033)

**Checkpoint**: The choice lasts, and no saved data has changed

---

## Phase 5: User Story 3 - Switch in Any Window (Priority: P3)

**Goal**: The toggle is also in the icon strip and in the open bar of a narrow window.

**Independent Test**: Collapse the bar, point at the icon at its bottom, and press it. Then make the window 360 pixels wide, open the bar, and use the toggle there. The theme switches both times.

### Tests for User Story 3

- [X] T035 [P] [US3] Write failing tests in `src/components/ToggleSwitch.test.tsx`, `src/theme/SakuraToggle.test.tsx`, and `src/navigation/NavigationBar.test.tsx` for the strip: only the blossom is shown, the name for screen readers stays, the tooltip shows while pointed at or focused, and the same element keeps focus when the bar changes its form. When saving failed: the tooltip from the contract, a mark on the icon, and the message still announced and connected to the toggle
- [X] T036 [P] [US3] Extend `tests/e2e/sakura-mode.e2e.ts` with failing tests: pressing the blossom keeps the strip; pressing the toggle in the open bar keeps that open; and the state is the same in every form after resizing across 768 pixels. Extend `tests/e2e/responsive.e2e.ts`: at every existing size and in every form of the bar, all page buttons and the toggle are in reach without overlap, with the message too, and the tooltip is whole

### Implementation for User Story 3

- [X] T037 [US3] Let `src/components/ToggleSwitch.tsx` show only its icon, use that in `src/theme/SakuraToggle.tsx` with `Tooltip`, and show the toggle in the strip in `src/navigation/NavigationBar.tsx`, without moving up or down with the page buttons (depends on T035)
- [X] T038 [US3] Fix what `tests/e2e/responsive.e2e.ts` finds at 360 by 480 pixels in `src/navigation/NavigationBar.tsx` and `src/theme/SakuraToggle.tsx` (depends on T036, T037)
- [X] T039 [US3] Run all checks from `specs/007-sakura-mode/quickstart.md`, and do its manual scenarios 6, 7, and 9, and the message in the strip (depends on T038)

**Checkpoint**: All three stories work in every window

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T040 [P] Extend `tests/e2e/accessibility.e2e.ts`: the WCAG 2.1 AA rules for every page, form, question, and notification that it already opens, in the Sakura theme too; the toggle last in the order of Tab within the bar; only the open page's button and a switch that is on are solid; and the most important text stays the most prominent
- [X] T041 [P] Extend `tests/e2e/large-history.e2e.ts` with the time from pressing the toggle, with 200 entries shown, until the window has the new theme, measured in the window (SC-003), and the start in the Sakura theme (SC-007)
- [X] T042 [P] Describe Sakura Mode in `README.md` and under "New" in `CHANGELOG.md`
- [X] T043 [P] Add notes that point to this feature where `specs/002-home-page/spec.md` (FR-010, FR-012, FR-023) and `specs/002-home-page/contracts/ui.md` no longer hold
- [X] T044 Review every changed file against `Designs/design.md`, the design rules in `specs/007-sakura-mode/contracts/ui.md`, and each principle in `.specify/memory/constitution.md` (depends on T040, T041)
- [ ] T045 Run all checks, every manual scenario, and the time limits of `specs/007-sakura-mode/quickstart.md` with an optimized build (depends on T042, T043, T044)
- [ ] T046 Confirm that `.github/workflows/ci.yml` passes on Windows, macOS, and Linux. This needs a push, so ask the owner first (depends on T045)
- [ ] T047 Hand the test with at least 10 people (SC-001) to the owner, as described in `specs/007-sakura-mode/quickstart.md`. Automated tests cannot replace it

---

## Dependencies & Execution Order

### Phase Dependencies

```text
Setup (approval) → Foundational → US1 → US2 → US3 → Polish
```

- **Setup**: T001 blocks everything else except T003, which changes nothing.
- **Foundational**: Blocks every story, and must not change what users see.
- **Polish**: Needs all three stories.

### User Story Dependencies

- **US1**: Needs only the foundation.
- **US2**: Needs the theme and the toggle from US1.
- **US3**: Needs the toggle from US1. Only its message for a failed save needs US2.

US2 and US3 both change `src/theme/SakuraToggle.tsx` and `tests/e2e/sakura-mode.e2e.ts`, so take them in order.

### Within Each User Story

- Tests are written and seen to fail before the code.
- Rust first, then the commands in the frontend, then the toggle, the bar, and `src/App.tsx`.

## Parallel Examples

```text
Foundation:    T004 and T005
User Story 1:  T009, T010, T011, T012; then T016 and T017 beside T015
User Story 2:  T021, T022, T023, T024, T025; then T028 beside T026
User Story 3:  T035 and T036
Polish:        T040, T041, T042, T043 (write together, run end-to-end tests one at a time)
```

## Implementation Strategy

### MVP First

1. Finish Setup and Foundational.
2. Finish User Story 1, then stop and look at every page in the Sakura theme.

This is the best moment to change a shade, because nothing else depends on the values yet, and the database has not changed.

### Incremental Delivery

Build one story at a time. At each checkpoint, run all checks and confirm that earlier stories still work. Release after the third story and the final checks, together with the other
features of the next release, so that users change their database only once.

## Notes

- Commit only when the owner has agreed to it.
- There are no new exceptions to `Designs/design.md`. The two agreed ones from 003 still apply.

## Results (2026-12-25, Linux)

- **Before this feature**: 896 unit tests and all Rust tests passed. Of 372 end-to-end tests, one failed: `loans.e2e.ts` still expected the home page from before the last change of the loans. The test was corrected.
- **With this feature**: 972 unit tests, all Rust tests, and 393 end-to-end tests pass. With an optimized build, the theme switches in 0.08 seconds with 200 entries shown, and Home is complete 0.6 seconds after starting.
- **Found on the way**: a choice was lost when the app was closed while it was still reading. See `research.md` section 6.
- **Manual scenarios**: 1 to 11 and the failed save were done by the end-to-end tests in the real app, and both themes were looked at in screenshots of every form of the bar. That nothing is drawn before the theme is known is checked by `src/start-app.test.tsx`; nobody has watched the start by eye.
- **Still open**: scenario 12 (less transparency in the system) for T045, then T046 and T047.
