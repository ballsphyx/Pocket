# Implementation Plan: Light Mode

**Branch**: `009-light-mode` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Summary

The page is already marked with its theme, and `src/theme.css` has a set of colors for each. A second mark, for the mode, adds two sets of light colors. Both choices are kept in the same row and are read and saved
together. New is the start: a window that is still empty has to be light too, so Rust reads the saved mode before it creates the window. The mode toggle is directly above "Sakura Mode".
See [research.md](./research.md) for the reasoning.

`Designs/design.md` demands near-black backgrounds. The change to it, with every light color, is proposed in [contracts/design-rules.md](./contracts/design-rules.md) and **needs the project owner's approval before anything is built** (FR-022).

## Technical Context

**Language/Version**: TypeScript 7.1; Rust stable

**Primary Dependencies**: React 19, Tailwind CSS 4, Vite 8, Tauri 2.13, rusqlite 0.43, rusqlite_migration 2.9. Nothing is added.

**Storage**: SQLite, accessed only from Rust. One migration step that adds a column to `preferences`.

**Testing**: Vitest 5 with React Testing Library, cargo test, WebdriverIO 10 with `@wdio/tauri-service` 2.0

**Target Platform**: Windows, macOS, and Linux desktops

**Project Type**: Desktop app

**Performance Goals**: The window has the new look within 0.1 seconds, also with 10,000 entries (SC-003). The home page is shown within 2 seconds of starting the app (SC-007).

**Constraints**: Works offline; the saved theme and all other data stay; usable from 360 pixels wide and 480 high; both dark looks stay exactly as they are; every rule in `Designs/design.md`

**Scale/Scope**: One user, four looks, two toggles, five pages and all of their dialogs

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Checked against constitution v1.13.0.

| Principle | How the plan complies | Before research | After design |
|---|---|---|---|
| I. Safe Rust | Nothing needs `unsafe` | Pass | Pass |
| II. Explicit Error Handling | Commands return errors with `?`. Reading the mode before the window exists returns an `Option`, and nothing means dark, as FR-020 asks. | Pass | Pass |
| III. Borrow Before Owning | Functions borrow the path or connection. A look is a small `Copy` value. | Pass | Pass |
| IV. Descriptive Naming | `get_theme` and `set_theme` become `get_look` and `set_look`, because they now handle both choices | Pass | Pass |
| V. Test-First | Each step below starts with failing tests | Pass | Pass |
| VI. Complete Test Coverage Levels | Unit tests for colors, toggles, and the order of saving; integration tests for the commands, the migration, and the React app with mocked commands; end-to-end tests for each story | Pass | Pass |
| VII. User Interface Design | "Both MUST have near-black backgrounds" and "modern and dark" forbid this feature. The [amendment](./contracts/design-rules.md) changes them, and everything else is mapped in the [UI contract](./contracts/ui.md#design-rules). | **Needs amendment** | **Pass once the amendment is approved** |
| Technology Stack | The choice is stored in SQLite through Rust. React only shows the look and sends the choice. | Pass | Pass |

The conflict with principle VII is what the user asked for, so the constitution's amendment process resolves it. It blocks implementation, but not `/speckit-tasks`.

## Project Structure

### Documentation (this feature)

```text
specs/008-light-mode/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── design-rules.md          # The proposed change to Designs/design.md, with every color
│   ├── tauri-commands.md
│   └── ui.md
├── checklists/requirements.md
└── tasks.md                     # Created by /speckit-tasks
```

### Source Code (repository root)

New and changed files only. Unit tests sit beside the files they cover.

```text
Designs/design.md                # Changed after approval: a dark and a light mode
.specify/memory/constitution.md  # Changed with it: version 1.14.0

index.html                       # Changed: marks the page with the mode before anything is drawn
public/mark-mode.js              # New: the script for that

src-tauri/
├── tauri.conf.json              # Changed: Rust creates the window, not the configuration
├── src/
│   ├── database.rs              # Changed: migration step 7
│   ├── look.rs                  # Was theme.rs: both choices, and reading the mode before the window exists
│   ├── window.rs                # New: creates the window in a mode, and changes that later
│   └── lib.rs, commands.rs      # Changed: get_look, set_look, and set_window_mode
└── tests/
    ├── common/mod.rs            # Changed: calls the new commands
    ├── look.rs                  # Was theme.rs: also the mode, and the four looks
    └── migration.rs, interruption.rs   # Changed: the new version, and a theme saved by version 6

src/
├── start-app.tsx, App.tsx       # Changed: a look instead of a theme
├── theme.css                    # Changed: the light colors of both themes, and one for text on red buttons
├── theme.test.ts                # Changed: every check runs for all four looks
├── api/commands.ts, types.ts, mock-commands.ts   # Changed: the commands
├── theme/
│   ├── use-look.ts              # Was use-theme.ts: both choices, saved together and in order
│   ├── LookToggles.tsx          # New: both toggles with their one message
│   ├── ModeToggle.tsx           # New
│   └── SakuraToggle.tsx         # Changed: the message moves to LookToggles
├── navigation/NavigationBar.tsx # Changed: LookToggles at the bottom
└── components/
    ├── ToggleSwitch.tsx         # Changed: shares its row and track with the mode toggle
    ├── ToggleRow.tsx            # New: that row and track
    └── Button.tsx               # Changed: the color of text on red buttons

tests/e2e/
├── light-mode.e2e.ts            # New: Stories 1 to 4
├── support/                     # Changed: the toggle, and databases of version 6
└── accessibility.e2e.ts, responsive.e2e.ts, sakura-mode.e2e.ts, large-history.e2e.ts, upgrade.e2e.ts   # Changed: the light looks, and the new message

README.md, CHANGELOG.md          # Changed: describe the feature
specs/007-sakura-mode/           # Changed: notes where it no longer holds, pointing here
```

**Structure Decision**: Keep the existing layout. Files named after the theme that now handle both choices are renamed after the look.

## Implementation Approach

Every step writes failing tests first, then the code. The app works after each step.

1. **Design rules**: Get the amendment approved, then change `Designs/design.md` and the constitution's version. Nothing below starts before this.
2. **Foundation**: Rename theme to look where both are meant, give text on red buttons its own color, and let `theme.test.ts` check a look against its least favorable background, light or dark. The app looks exactly the same.
3. **Story 1, switching**: The light colors of the standard theme, the mode in `useLook` without saving, and the mode toggle in the full bar.
4. **Story 2, combining**: The light colors of the Sakura theme, and going through all four looks.
5. **Story 3, remembering**: The migration and the commands, creating the window in the saved mode, marking the page before it is drawn, and one message for both choices.
6. **Story 4, any window**: The icon in the strip with its tooltip, and both toggles in the open bar, down to 360 by 480 pixels.
7. **Final checks**: WCAG 2.1 AA and layout of every page and dialog in all four looks, the time limits, every rule in `Designs/design.md`, and all three systems in CI.

## Risks

| Risk | Response |
|---|---|
| A dark flash at the start in the light mode | The window's own background, the page's mark, and the app each start light. This is **not tried in the real app yet**, so step 5 starts with an end-to-end test of it, and CI repeats it on each system ([research](./research.md#4-opening-in-the-right-mode)). |
| Reading the mode first delays the window, or fails | It reads one row, changes nothing, and does not wait for a locked file. Anything unexpected means dark. |
| Creating the window in Rust behaves differently from the configuration | It uses the same settings from `tauri.conf.json`. All existing end-to-end tests run against it. |
| A color works only on dark backgrounds | One was found: the text of red buttons. A test requires a light value for every color that is not on a short list of shared ones. Home, Income/Expense, Budget, a form, and a delete question were already looked at in both light looks. The end-to-end tests cover the rest. |
| Changing the window's mode on Linux changes the system's widgets while the app is open | Checked in `light-mode.e2e.ts` with an open list of options, and by hand on each system |
| The message covers the page buttons in a low window | Measured: the present one would, by 14 pixels at 768 by 480. The new one leaves 10 there, and 34 at 360 by 480 ([research](./research.md#7-space-for-two-toggles)). |
| Versions before this one cannot open the changed database | They refuse to and leave the file as it is, as before. While developing, use a separate data folder ([quickstart](./quickstart.md)). |

## Complexity Tracking

No new exceptions once the design rules are amended. The two of [003](../003-manage-accounts/plan.md#complexity-tracking) still apply to the same pages.
