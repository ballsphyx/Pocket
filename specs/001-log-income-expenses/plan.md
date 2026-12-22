# Implementation Plan: Log Income and Expenses

**Branch**: `001-log-income-expenses` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary

Build the first version of Pocket: a desktop app where one user logs, edits, and deletes income and
expenses in Philippine pesos and sees a Total Balance. Rust validates and stores entries in a local
SQLite database and calculates the balance. A single React screen calls it through five Tauri
commands. See [research.md](./research.md) for the reasoning.

## Technical Context

**Language/Version**: Rust stable (1.100 installed), TypeScript 7.1

**Primary Dependencies**: Tauri 2.13, rusqlite 0.43 (bundled), rusqlite_migration 2.9, chrono 0.4,
thiserror 2, React 19, Vite 8, Tailwind CSS 4

**Storage**: SQLite file in the user's app data folder, accessed only from Rust

**Testing**: cargo test, Vitest 5 with React Testing Library, WebdriverIO 10 with
`@wdio/tauri-service` 2.0

**Target Platform**: Windows, macOS, and Linux desktops

**Project Type**: Desktop app

**Performance Goals**: List and balance updated within 1 second of a save, edit, or deletion

**Constraints**: Works offline; exact to the centavo; usable from 360 pixels wide

**Scale/Scope**: One user, 10,000 entries, one screen

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Checked against constitution v1.1.0. The design rules, now in `Designs/design.md`, were added later and
checked after the redesign.

| Principle | How the plan complies | Before research | After design |
|---|---|---|---|
| I. Safe Rust | No `unsafe` is needed; the `unsafe_code` lint is set to deny | Pass | Pass |
| II. Explicit Error Handling | Typed errors returned as `Result`; Clippy denies `unwrap()` outside tests | Pass | Pass |
| III. Borrow Before Owning | Validation and queries borrow their inputs; checked in review | Pass | Pass |
| IV. Descriptive Naming | Commands and functions are named for their action, such as `create_entry` | Pass | Pass |
| V. Test-First | Each step below starts with failing tests | Pass | Pass |
| VI. Complete Test Coverage Levels | Unit, integration, and end-to-end tests for every user story | Pass | Pass |
| VII. User Interface Design | Shared Tailwind theme, glass styles, and components; tested at 360 pixels; `src/theme.test.ts` checks neutral colors and worst-case contrast | Pass | Pass |
| Technology Stack | Tauri, Rust, React, TypeScript, Tailwind, and SQLite only through Rust | Pass | Pass |

No violations.

## Project Structure

### Documentation (this feature)

```text
specs/001-log-income-expenses/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── tauri-commands.md
│   └── ui.md
├── checklists/
│   ├── data-ux.md
│   └── requirements.md
└── tasks.md                 # Created by /speckit-tasks
```

### Source Code (repository root)

```text
src/                         # React frontend
├── main.tsx
├── App.tsx                  # The single screen
├── App.test.tsx             # Integration tests with mocked IPC
├── theme.css                # Tailwind theme
├── api/                     # Typed command calls
├── components/              # Shared: Button, fields, Dialog, StatusMessage
├── entries/                 # Form, list, balance, edit and delete dialogs
└── format/                  # Peso and date display
                             # Unit tests sit beside the files they cover

src-tauri/
├── Cargo.toml
├── tauri.conf.json
├── tauri.e2e.conf.json      # Test build only
├── capabilities/
├── src/
│   ├── main.rs
│   ├── lib.rs               # App setup
│   ├── commands.rs          # The five commands; no business logic
│   ├── error.rs
│   ├── database.rs          # Opening and migrations
│   └── entries/
│       ├── mod.rs
│       ├── model.rs         # Entry, entry type, categories
│       ├── validation.rs    # Form values to a valid entry
│       └── repository.rs    # SQL
└── tests/                   # Integration tests

tests/
├── e2e/                     # WebdriverIO journeys
└── fixtures/                # JSON shared by Rust and TypeScript tests

.github/workflows/ci.yml     # All checks on all three systems
```

**Structure Decision**: Tauri's standard layout, with the frontend in `src/` and Rust in
`src-tauri/`. Rust is one crate, with entry logic kept apart from Tauri so that it can be tested
without a window.

## Implementation Approach

Every step writes failing tests first, then the code.

1. **Setup**: Create the app, theme, lints, and test tools. Prove that one trivial end-to-end test
   runs, and check the date and time fields on Linux. These are the two riskiest unknowns.
2. **Foundation**: Database, errors, categories, validation, and shared components.
3. **Story 1, log an expense**: Create and list entries. This is the first usable version.
4. **Story 2, log income**: Entry type switch and income categories.
5. **Story 3, Total Balance**: Balance in `get_overview` and on screen.
6. **Story 4, past dates**: Date and time fields, including the future-date rule.
7. **Story 5, edit and delete**: Dialogs and the two remaining commands.
8. **Final checks**: 10,000-entry timing, 360-pixel layout, keyboard use, WCAG 2.1 AA, all three systems, and a
   check that release builds exclude the test driver.

## Risks

| Risk | Response |
|---|---|
| The end-to-end service is new and its docs disagree in places | Prove it in step 1. On failure, use `tauri-driver` for Windows and Linux and decide on macOS separately. |
| Date fields behave differently on Linux | Check in step 1; Rust validates regardless. A picker library is the fallback. |
| macOS and Windows cannot be tested on this Linux machine | Run every check in CI on all three systems. |
| The app identifier sets the data folder, so changing it later strands saved entries | Confirm it before the first release. |

## Complexity Tracking

No constitution violations to justify.
