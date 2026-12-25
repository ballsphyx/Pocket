# Tasks: Light Mode

**Input**: Design documents from `/specs/008-light-mode/`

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
- "All checks" means every command under "Automated checks" in `specs/008-light-mode/quickstart.md`
- Exact texts and behavior come from `specs/008-light-mode/contracts/ui.md`, commands and types from `specs/008-light-mode/contracts/tauri-commands.md`, and every color from `specs/008-light-mode/contracts/design-rules.md`
- `Look.id`, `Look.theme`, and `Look.mode` are defined under "Look" in `specs/008-light-mode/data-model.md`
- End-to-end tests open real windows. Close each window before opening the next, and never run two at once. If the owner has a Pocket window open, wait or ask
- Use a separate `POCKET_DATA_DIR` for every manual try. Once T031 is done, opening real data makes it unreadable for versions and branches without this feature. A `tauri dev` that is still running does that by itself, so ask the owner to close it before the first change under `src-tauri/`

## Phase 1: Setup

**Purpose**: Approved design rules and a known good starting point. There is nothing to install.

- [X] T001 Get the project owner's approval of `specs/008-light-mode/contracts/design-rules.md`, with its colors, and set its status to approved. **No rule or code changes before this** (FR-022)
- [X] T002 Change `Designs/design.md` as approved, and set the version in `.specify/memory/constitution.md` to 1.14.0 with the date of the change. When this is committed, the message gives the reason, as the constitution requires (depends on T001)
- [ ] T003 Run all checks from `specs/008-light-mode/quickstart.md` before changing any code. Note the results, so that later failures can be told apart

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The code speaks of a look where it means both choices, and is ready for light colors. Users see no difference.

**⚠️ CRITICAL**: No story can start until this phase is complete

### Tests for the foundation

> Write these first and see them fail

- [X] T004 [P] In `src/theme.test.ts`, write failing checks for the color `on-danger`: it equals `ink` in both dark themes (FR-015), and text in it is readable on both red buttons. Prepare the file for looks: read the colors of a mode and a theme together, and check each pair on the darkest and the lightest background that each surface can have, not only on the lightest. The dark looks pass at once
- [X] T005 [P] Change `src/components/Button.test.tsx` to expect `text-on-danger` on red buttons, and see it fail
- [X] T006 [P] Write failing tests in the new `src/components/ToggleRow.test.tsx` for the row and track that both toggles share: icon, text, track with its knob at either end, solid or outlined, and only the icon when asked. The tests in `src/components/ToggleSwitch.test.tsx` stay as they are

### Implementation of the foundation

- [X] T007 Add `on-danger` with both dark values to `src/theme.css`, and use it in `src/components/Button.tsx` (depends on T004, T005)
- [X] T008 Move the row and track out of `src/components/ToggleSwitch.tsx` into `src/components/ToggleRow.tsx` (depends on T006)
- [X] T009 Add the types `Mode` and `Look` to `src/api/types.ts`. Rename `src/theme/use-theme.ts` and its test to `use-look`, and let it, `src/start-app.tsx`, `src/App.tsx`, and their tests pass a look that is always dark for now. The commands stay as they are until T035 (after T007, T008)
- [ ] T010 Run `npm run typecheck`, `npm test`, and `npm run test:e2e`, and compare with the results noted in T003 for `specs/008-light-mode/quickstart.md` (depends on T009)

**Checkpoint**: The app looks exactly the same as before

---

## Phase 3: User Story 1 - Switch Between Dark and Light (Priority: P1) 🎯 MVP

**Goal**: The mode toggle in the full bar switches the whole app between dark and light in the standard theme. The choice is not remembered yet.

**Independent Test**: In a wide window with "Sakura Mode" off, press the mode toggle and open every page, a form, and a delete question. All are light and readable, and the toggle says "Light Mode". Press it again, and everything looks as before.

### Tests for User Story 1

- [X] T011 [P] [US1] In `src/theme.test.ts`, run every check for the light standard look too, and write failing checks that each color has a light value or is on a list of those that stay the same, that backgrounds are nearly white and main text is nearly black, and that every color without a meaning is neutral (FR-007, FR-008, FR-014)
- [X] T012 [P] [US1] Extend `src/theme/use-look.test.ts` with failing tests: the root element is marked with the mode, both change together in both directions, and the theme stays
- [X] T013 [P] [US1] Write failing tests in the new `src/theme/ModeToggle.test.tsx`: a button, not a switch, with the text, icon, description, and knob from the contract in each mode; its track is solid in both; by mouse, Space, and Enter with focus kept; the new mode is announced once after a switch and not at the start; and no solid background (FR-002 to FR-006)
- [X] T014 [US1] Write failing tests in `src/navigation/NavigationBar.test.tsx` that the mode toggle is after the page buttons and directly before the Sakura toggle, and in `src/App.test.tsx` that using it changes the mode on every page and nothing else: same theme, page, form of the bar, and open loan, no notification, and no change of saved data; and that it is out of reach while a form is open (depends on T012, T013)
- [X] T015 [US1] Write failing end-to-end tests in the new `tests/e2e/light-mode.e2e.ts`, with helpers for the toggle and the mode in `tests/e2e/support/screen.ts`: on every page, in a form with an open list of options, a delete question, and a notification, no element has a color that only the dark look has; income stays green and errors red; the scroll position stays; and switching back gives every element the computed colors it had before

### Implementation for User Story 1

- [X] T016 [US1] Add the light standard values from the contract to `src/theme.css` for a root element marked with `data-mode="light"`, with `color-scheme: light` (depends on T011)
- [X] T017 [P] [US1] Mark and switch the mode in `src/theme/use-look.ts` (depends on T012)
- [X] T018 [P] [US1] Draw the moon and the sun with lines on a square of 16 by 16, like the icons of the pages, and write `src/theme/ModeToggle.tsx` with `ToggleRow` and `LineIcon` (depends on T013)
- [X] T019 [US1] Write `src/theme/LookToggles.tsx` with both toggles, put it at the bottom of `src/navigation/NavigationBar.tsx` so that the Sakura toggle does not move, and connect it in `src/App.tsx`. The strip does not have the mode toggle yet (T045) (depends on T014, T017, T018)
- [ ] T020 [US1] Run all checks from `specs/008-light-mode/quickstart.md`, and do its manual scenarios 1 to 4, 9, and 13 (depends on T015, T016, T019)

**Checkpoint**: The light mode works in the whole app until it is closed

---

## Phase 4: User Story 2 - Combine It with Sakura Mode (Priority: P2)

**Goal**: All four looks work, and each toggle changes only its own part.

**Independent Test**: Go through all four looks with both toggles in different orders. Each toggle changes only its own part, and both dark looks are exactly as before.

### Tests for User Story 2

- [X] T021 [P] [US2] In `src/theme.test.ts`, run every check for the light Sakura look too, and write failing checks that each light color has a value for it or is on a list of those that stay the same; that `canvas` is the same as in the light standard look; that every color without a meaning is neutral or tinted pink; and that `danger` differs in hue by at least 35 degrees from `accent`, `accent-hover`, `ink`, `faded`, and `outline` (FR-009, FR-011)
- [X] T022 [P] [US2] Write tests in `src/theme/use-look.test.ts` and `src/App.test.tsx` that all four looks are reached from each other, in any order, and that each toggle keeps the other's state (FR-016). Those that pass at once protect what US1 built
- [X] T023 [P] [US2] Extend `tests/e2e/light-mode.e2e.ts` with failing tests: the light Sakura look on every page, in a form, a delete question, and a notification, without a color that only another look has; an error and an overspent budget in their red; and both dark looks with the computed colors they had at the start

### Implementation for User Story 2

- [X] T024 [US2] Add the light Sakura values from the contract to `src/theme.css`, for a root element marked with both (depends on T021)
- [ ] T025 [US2] Run all checks from `specs/008-light-mode/quickstart.md`, and do its manual scenarios 5 and 6. Fix what `tests/e2e/light-mode.e2e.ts` finds in `src/theme.css` (depends on T022, T023, T024)

**Checkpoint**: All four looks work until the app is closed. The database has not changed yet, so this is the best moment to change a shade

---

## Phase 5: User Story 3 - Keep My Mode (Priority: P3)

**Goal**: Pocket opens in the look that was chosen last, from the first moment, also while the window is still empty.

**Independent Test**: For each of the four looks, choose it, close the app, and open it again. It has that look from the first moment, and both toggles match it.

### Tests for User Story 3

- [X] T026 [P] [US3] Extend `src-tauri/tests/migration.rs` and `src-tauri/tests/interruption.rs` with failing tests on a database with `user_version` 6, once with a saved Sakura theme and once without a choice: the theme and every other value stay the same, the mode is dark, and a failed or stopped step leaves version 6 unchanged. Raise the latest version to 7
- [X] T027 [P] [US3] Write failing checks in `src-tauri/tests/database.rs` that `preferences` refuses every value that breaks the rules in data-model.md for `Look.id`, `Look.theme`, and `Look.mode`, and a second row
- [X] T028 [P] [US3] Rename `src-tauri/tests/theme.rs` to `src-tauri/tests/look.rs`, call `get_look` and `set_look` in `src-tauri/tests/common/mod.rs`, and write failing tests: dark and standard without a choice; each of the four looks saved, read, and still there after reopening; an unknown mode or theme is refused and changes nothing; a database that cannot be opened gives `storage` for both; and no entry, account, budget, or loan changes
- [X] T029 [US3] Write failing tests for reading the mode before the window exists, in `src-tauri/tests/look.rs`: the saved mode; and dark for no file, which is not created, no row, a database of version 6, which is not migrated, a damaged file, and a locked one, for which it does not wait (after T028, in the same file)
- [X] T030 [P] [US3] Write failing tests in the frontend. `src/theme/use-look.test.ts`: both choices are saved together, one command at a time and then only the latest look; `set_window_mode` is sent at once when the mode changes, and its failure changes nothing; and it says which choices are not saved. `src/start-app.test.tsx`: nothing is drawn before the look is known, both toggles fit it, and it wins over the mark that the page started with. A new `src/mark-mode.test.ts`: `public/mark-mode.js` marks the root element with the given mode, or as dark without one, and `index.html` loads it before everything else that is drawn

### Implementation for User Story 3

- [X] T031 [US3] Add migration step 7 to `src-tauri/src/database.rs`: the column `mode` with the rules that data-model.md defines for `Look.mode` (depends on T026, T027)
- [X] T032 [US3] Rename `src-tauri/src/theme.rs` to `src-tauri/src/look.rs`, and let it read and save `Look.theme` and `Look.mode` as defined in data-model.md, in one statement. Add reading the mode early, read-only and without waiting. Replace the commands in `src-tauri/src/commands.rs` and `src-tauri/src/lib.rs`, and see T028 and T029 pass (depends on T028, T029, T031)
- [X] T033 [US3] Write a failing end-to-end test in `tests/e2e/light-mode.e2e.ts` for the start in the light mode, before building it: `window.POCKET_MODE` is there, the page was marked before its first frame, and the system's own colors in it are light. This is the first try of the start in a real window, so if a part of `specs/008-light-mode/research.md` section 4 does not work, change the plan there first
- [X] T034 [US3] Write `src-tauri/src/window.rs`, which creates the window from the settings in `src-tauri/tauri.conf.json` with the background and theme of the mode and sets `window.POCKET_MODE`, and add `set_window_mode`. Stop the configuration from creating the window, and create it in the setup of `src-tauri/src/lib.rs` once the data folder is known. Write `public/mark-mode.js`, and load it in `index.html` (depends on T030, T032, T033)
- [X] T035 [US3] Replace the commands in `src/api/commands.ts` and `src/api/mock-commands.ts`, and use them in `src/theme/use-look.ts` and `src/start-app.tsx` (depends on T030, T032)
- [X] T036 [US3] Write failing tests in the new `src/theme/LookToggles.test.tsx`, in `src/theme/SakuraToggle.test.tsx`, and in `src/App.test.tsx` for the one message above both toggles: its exact text, announced once also when neither choice is saved, connected to each toggle whose choice is not saved, still there after changing page, and gone after a later save that works. Then move it from `src/theme/SakuraToggle.tsx` to `src/theme/LookToggles.tsx` (depends on T035)
- [X] T037 [US3] In `tests/e2e/support/app.ts`, let the helpers that go back to an older database remove the column too, add one for version 6, and let the one that refuses saving refuse a look. Extend `tests/e2e/upgrade.e2e.ts`: data with a saved Sakura theme opens black and pink, with "Dark Mode" and all data unchanged. Expect the new message in `tests/e2e/sakura-mode.e2e.ts` and `tests/e2e/accessibility.e2e.ts` (depends on T034, T036)
- [X] T038 [US3] Extend `tests/e2e/light-mode.e2e.ts`: each of the four looks is there after a restart with both toggles to match; after 9 quick presses of both, the last look is; closing right after a switch keeps it; and when saving is refused, the look switches with one message, which goes away once saving works (depends on T037)
- [ ] T039 [US3] Run all checks from `specs/008-light-mode/quickstart.md`, and do its manual scenarios 7 and 11, "Updating with a saved theme", and "When the choice cannot be saved" in the full bar. Look at the start in both light looks for a dark flash (depends on T038)

**Checkpoint**: Both choices last, and no saved data has changed

---

## Phase 6: User Story 4 - Switch in Any Window (Priority: P4)

**Goal**: The mode toggle is also in the icon strip and in the open bar of a narrow window.

**Independent Test**: Collapse the bar, point at the mode icon, and press it. Then make the window 360 by 480 pixels, open the bar, and use both toggles there. Each press works, and everything in the bar is in reach.

### Tests for User Story 4

- [X] T040 [P] [US4] Write failing tests in `src/theme/ModeToggle.test.tsx`, `src/theme/LookToggles.test.tsx`, and `src/navigation/NavigationBar.test.tsx` for the strip: only the icon is shown, the name for screen readers stays, the tooltip says the mode and changes with it, and the same element keeps focus when the bar changes its form. When saving failed: the tooltip and a mark on the icon only for each choice that is not saved, and the message still announced
- [X] T041 [P] [US4] Extend `tests/e2e/light-mode.e2e.ts` with failing tests: pressing the icon keeps the strip, and its icon and tooltip change; pressing the toggle in the open bar keeps that open; and the text is the same in every form after resizing across 768 pixels
- [X] T042 [P] [US4] Extend `tests/e2e/responsive.e2e.ts` with failing tests: at every existing size, at 768 by 480, and at 360 by 480 pixels, in every form of the bar, all page buttons and both toggles are in reach without overlap, with the message too, and both tooltips are whole

### Implementation for User Story 4

- [X] T043 [US4] Let `src/theme/ModeToggle.tsx` show only its icon with `Tooltip`, and share the mark of an unsaved choice with `src/theme/SakuraToggle.tsx` (depends on T040)
- [X] T044 [US4] Pass on which choices are not saved in `src/theme/LookToggles.tsx` (depends on T043)
- [X] T045 [US4] Show both toggles in the strip in `src/navigation/NavigationBar.tsx`, without moving up or down with the page buttons (depends on T044)
- [X] T046 [US4] Fix what `tests/e2e/responsive.e2e.ts` finds in `src/navigation/NavigationBar.tsx` and `src/theme/LookToggles.tsx` (depends on T041, T042, T045)
- [ ] T047 [US4] Run all checks from `specs/008-light-mode/quickstart.md`, and do its manual scenarios 8 and 10, and the message in the strip (depends on T046)

**Checkpoint**: All four stories work in every window

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T048 [P] Extend `tests/e2e/accessibility.e2e.ts`: the WCAG 2.1 AA rules for every page, form, question, and notification that it already opens, in all four looks; the mode toggle directly before the Sakura toggle in the order of Tab; and only the open page's button and the tracks of the toggles are solid in the bar
- [X] T049 [P] Extend `tests/e2e/large-history.e2e.ts` with the time from pressing the mode toggle, with 200 entries shown, until the window has the new look (SC-003), and the start in both light looks (SC-007)
- [X] T050 [P] Describe the light mode in `README.md`, also in its table of folders if that no longer fits, and under "New" in `CHANGELOG.md`
- [X] T051 [P] Add notes that point to this feature where `specs/007-sakura-mode/spec.md`, `specs/007-sakura-mode/contracts/ui.md`, `specs/007-sakura-mode/contracts/tauri-commands.md`, and `specs/002-home-page/spec.md` (FR-012) no longer hold
- [X] T052 Review every changed file against `Designs/design.md`, the design rules in `specs/008-light-mode/contracts/ui.md`, and each principle in `.specify/memory/constitution.md` (depends on T048, T049)
- [ ] T053 Run all checks, every manual scenario, and the time limits of `specs/008-light-mode/quickstart.md` with an optimized build (depends on T050, T051, T052)
- [ ] T054 Confirm that `.github/workflows/ci.yml` passes on Windows, macOS, and Linux. This needs a pull request, so ask the owner first (depends on T053)
- [ ] T055 Hand the test with at least 10 people (SC-001) to the owner, as described in `specs/008-light-mode/quickstart.md`. Automated tests cannot replace it

---

## Dependencies & Execution Order

### Phase Dependencies

```text
Setup (approval) → Foundational → US1 → US2 → US3 → US4 → Polish
```

- **Setup**: T001 blocks everything else except T003, which changes nothing.
- **Foundational**: Blocks every story, and must not change what users see.
- **Polish**: Needs all four stories.

### User Story Dependencies

- **US1**: Needs only the foundation.
- **US2**: Needs the mode and its toggle from US1.
- **US3**: Needs US1. Its tests of all four looks need US2.
- **US4**: Needs the toggle from US1. Only what it shows after a failed save needs US3.

US2 to US4 all change `tests/e2e/light-mode.e2e.ts`, and US3 and US4 both change `src/theme/LookToggles.tsx`, so take them in order.

### Within Each User Story

- Tests are written and seen to fail before the code.
- Rust first, then the commands in the frontend, then the toggles, the bar, and `src/App.tsx`.

## Parallel Examples

```text
Foundation:    T004, T005, T006
User Story 1:  T011, T012, T013; then T017 and T018 beside T016
User Story 2:  T021, T022, T023
User Story 3:  T026, T027, T028, T030; T029 shares a file with T028, so write it after that
User Story 4:  T040, T041, T042
Polish:        T048, T049, T050, T051 (write together, run end-to-end tests one at a time)
```

## Implementation Strategy

### MVP First

1. Finish Setup and Foundational.
2. Finish User Story 1, then stop and look at every page in the light mode.

### Incremental Delivery

Build one story at a time. At each checkpoint, run all checks and confirm that earlier stories still work. Release after the fourth story and the final checks, so that users change their database only once.

## Notes

- Commit only when the owner has agreed to it.
- There are no new exceptions to `Designs/design.md`. The two agreed ones from 003 still apply.

## Results (2026-12-25)

The project owner asked to run only tests that are related to the toggles. So T003, T010, T020, T025, T039, T047, and T053 stay open: the related checks in them were run, but not all checks, and the manual scenarios were not done by hand.

| Checked on Linux | Result |
|---|---|
| Rust: `look`, `migration`, `database`, `interruption`, Clippy, and formatting | All pass |
| Frontend: `src/theme*`, `src/navigation`, `src/App.test.tsx`, `src/start-app.test.tsx`, `src/mark-mode.test.ts`, `Button`, `ToggleRow`, `ToggleSwitch`, and types | All pass |
| End-to-end: `light-mode`, `sakura-mode`, `accessibility` | All pass |
| End-to-end: the related parts of `upgrade`, `responsive`, and `large-history` | All pass |
| Time to switch with 10,000 entries, optimized build, 4 runs | 37 to 66 ms (limit 100) |
| Time to start with 10,000 entries, optimized build, 4 runs | 0.5 to 0.7 s (limit 2) |

Changed from the plan because of what the tests found:

- Every choice is sent at once with a number, instead of one at a time. Otherwise, closing the app right after two quick choices could lose the second one.
- The window gets the new mode after the page has drawn it. Otherwise, a switch could take longer than 0.1 seconds.
