# Implementation Plan: Sakura Mode

**Branch**: `008-sakura-mode` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Summary

The colors of the app already come from one list of variables in `src/theme.css`. The Sakura theme is a second set of values for the same variables, which applies while the root element of the
page is marked with it. Switching changes that one mark, so everything changes in the same frame. The choice is saved in a new table with at most one row, through two new commands, and is read before the
app draws anything. The toggle extends the existing `ToggleSwitch`. See [research.md](./research.md) for the reasoning.

`Designs/design.md` allows only one theme now. The change to it is proposed in [contracts/design-rules.md](./contracts/design-rules.md) and **needs the project owner's approval before the theme is built** (FR-018).

## Technical Context

**Language/Version**: TypeScript 7.1; Rust stable

**Primary Dependencies**: React 19, Tailwind CSS 4, Vite 8, Tauri 2.13, rusqlite 0.43, rusqlite_migration 2.9. Nothing is added.

**Storage**: SQLite, accessed only from Rust. One migration step that adds a table and touches no other.

**Testing**: Vitest 5 with React Testing Library, cargo test, WebdriverIO 10 with `@wdio/tauri-service` 2.0

**Target Platform**: Windows, macOS, and Linux desktops

**Project Type**: Desktop app

**Performance Goals**: The window has the new theme within 0.1 seconds, also with 10,000 entries (SC-003). The home page is shown within 2 seconds of starting the app (SC-007).

**Constraints**: Works offline; no saved data may be changed; usable from 360 pixels wide and 480 high; the standard theme looks exactly as before; every rule in `Designs/design.md`

**Scale/Scope**: One user, two themes, one toggle, five pages and all of their dialogs

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Checked against constitution v1.12.0.

| Principle | How the plan complies | Before research | After design |
|---|---|---|---|
| I. Safe Rust | Nothing needs `unsafe` | Pass | Pass |
| II. Explicit Error Handling | Reading and saving return errors with `?`. The frontend then uses the standard theme, or says that the choice could not be saved. | Pass | Pass |
| III. Borrow Before Owning | Both functions borrow the connection. The theme is a small `Copy` value. | Pass | Pass |
| IV. Descriptive Naming | Names state their purpose, such as `read_theme`, `save_theme`, and `useTheme` | Pass | Pass |
| V. Test-First | Each step below starts with failing tests | Pass | Pass |
| VI. Complete Test Coverage Levels | Unit tests for the colors, the toggle, and the order of saving; integration tests that call both commands, migrate a database, and run the React app with mocked commands; end-to-end tests for each story | Pass | Pass |
| VII. User Interface Design | "There MUST be one theme" and "MUST be neutral" forbid this feature. The [amendment](./contracts/design-rules.md) changes both, and everything else is mapped in the [UI contract](./contracts/ui.md#design-rules). | **Needs amendment** | **Pass once the amendment is approved** |
| Technology Stack | The choice is stored in SQLite through Rust. React only shows the theme and sends the choice. | Pass | Pass |

The conflict with principle VII is what the user asked for, so it is resolved by the constitution's amendment process and not by an exception. It blocks implementation, but not `/speckit-tasks`.

## Project Structure

### Documentation (this feature)

```text
specs/007-sakura-mode/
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
Designs/design.md                # Changed after approval: two themes
.specify/memory/constitution.md  # Changed with it: version 1.13.0

src-tauri/
├── src/
│   ├── database.rs              # Changed: migration step 6
│   ├── lib.rs, commands.rs      # Changed: get_theme and set_theme
│   └── theme.rs                 # New: the two themes, reading and saving the choice
└── tests/
    ├── common/mod.rs            # Changed: calls the new commands
    ├── theme.rs                 # New: without a choice, saving, reopening, and a database that cannot be opened
    └── migration.rs, interruption.rs   # Changed: the new version, and data from version 5 stays the same

src/
├── main.tsx                     # Changed: only calls start-app.tsx
├── start-app.tsx                # New: reads the theme, marks the page with it, then draws the app
├── App.tsx                      # Changed: receives the first theme, and gives the bar what it needs
├── theme.css                    # Changed: the accent color, the Sakura values, and lights only once a theme is known
├── theme.test.ts                # Changed: every contrast check runs for both themes
├── api/commands.ts, types.ts    # Changed: the two commands
├── api/mock-commands.ts         # Changed: default answers for them in tests
├── theme/
│   ├── use-theme.ts             # New: the current theme, switching, and saving in order
│   └── SakuraToggle.tsx         # New: the toggle with its icon, tooltip, and message
├── navigation/NavigationBar.tsx # Changed: the toggle at the bottom
└── components/
    ├── ToggleSwitch.tsx         # Changed: can have an icon, and can show only that
    └── Button.tsx, ChoiceSwitch.tsx, ListRow.tsx, PocketMark.tsx, UsageBar.tsx   # Changed: the accent color for main actions, selection, focus, and fills

tests/e2e/
├── sakura-mode.e2e.ts           # New: Stories 1 to 3
├── support/                     # Changed: the toggle, and older databases without the new table
└── accessibility.e2e.ts, responsive.e2e.ts, large-history.e2e.ts, upgrade.e2e.ts   # Changed: also with the toggle and the Sakura theme

README.md, CHANGELOG.md          # Changed: describe the feature
specs/002-home-page/             # Changed: notes where it no longer holds, pointing here
```

**Structure Decision**: Keep the existing layout. The frontend gets a small `theme` folder beside `navigation`. Rust needs only one file.

## Implementation Approach

Every step writes failing tests first, then the code. The app works after each step.

1. **Design rules**: Get the amendment approved, then change `Designs/design.md` and the constitution's version. Nothing below starts before this.
2. **Foundation**: Give main actions, selection, focus, and fills their own color, `accent`, which is the same white as before. The app looks exactly the same. `theme.test.ts` now runs every check per theme.
3. **Story 1, switching**: The Sakura values, `useTheme` without saving, and the toggle in the full bar.
4. **Story 2, remembering**: The migration, both commands, reading the choice before the app is drawn, saving in order, and the message when that fails.
5. **Story 3, any window**: The icon in the strip with its tooltip, and the toggle in the open bar, down to 360 by 480 pixels.
6. **Final checks**: WCAG 2.1 AA and layout of every page and dialog in both themes, the time limits, every rule in `Designs/design.md`, and all three systems in CI.

## Risks

| Risk | Response |
|---|---|
| A part keeps the color of the other theme | Tailwind's own colors are already removed, and no component has a color of its own. A test requires each color of the standard theme to have a Sakura value or be on a short list of shared ones. |
| Red looks like pink | The Sakura theme has a warmer red. A test requires a difference in hue of at least 35 degrees from every pink ([research](./research.md#4-the-colors)). |
| The change to `accent` alters the standard theme | `accent` has the same value as `ink` there, and a test says so. Tests that look for `bg-ink` are updated in the same step. |
| The standard theme flashes at the start | The app is drawn only after the choice is read. Until then the window is plain near-black, which is the background of both themes. |
| Reading the choice delays the start | It is one row. Opening the database, which takes most of the time, happens anyway. SC-007 is measured as in the [quickstart](./quickstart.md#time-limits). |
| Quick presses are saved in the wrong order | Commands run in parallel in Rust, so the frontend sends one at a time and then only the latest choice |
| Versions before this one cannot open the changed database | They already refuse to and leave the file as it is. The release notes say so for this same release. While developing, use a separate data folder ([quickstart](./quickstart.md)). |
| The toggle and its message do not fit in a low window | The page buttons end at 304 pixels, and the toggle with the longest message needs about 150. Checked at 360 by 480 pixels in `responsive.e2e.ts`. |

## Complexity Tracking

No new exceptions once the design rules are amended. The two of [003](../003-manage-accounts/plan.md#complexity-tracking) still apply to the same pages.
