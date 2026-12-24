# Implementation Plan: Plan Budgets

**Branch**: `005-plan-budgets` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Summary

A budget is saved in two new tables, one for budgets and one for their planned expenses. Entries are not linked to it: what is
spent, received, left, and remaining is calculated from them in Rust each time the pages are read. `get_overview` returns every
budget with these amounts, so that all pages stay up to date in the way they already do. A new Budget page lists them, a form adds,
edits, and copies them, and the home page shows the current one beside "Recently added". See [research.md](./research.md) for the
reasoning.

`Designs/design.md` is binding for every part. [contracts/ui.md](./contracts/ui.md#design-rules) says how its rules are met and
checked.

## Technical Context

**Language/Version**: TypeScript 7.1; Rust stable

**Primary Dependencies**: React 19, Tailwind CSS 4, Vite 8, Tauri 2.13, rusqlite 0.43, rusqlite_migration 2.9, chrono 0.4.
Nothing is added.

**Storage**: SQLite, accessed only from Rust. One migration step that adds two tables and changes no existing one.

**Testing**: Vitest 5 with React Testing Library, cargo test, WebdriverIO 10 with `@wdio/tauri-service` 2.0

**Target Platform**: Windows, macOS, and Linux desktops

**Project Type**: Desktop app

**Performance Goals**: Every change shows within 1 second, the home page within 2 seconds of starting the app, also the first time after
the update, and the days and totals in the form within 0.1 seconds. All with an optimized build on the project owner's computer (SC-006).

**Constraints**: Works offline; no saved data may be lost or changed; usable from 360 pixels wide and 480 high; every rule
in `Designs/design.md`

**Scale/Scope**: One user, 10,000 entries, 1,000 transfers, 20 accounts, 100 budgets that each cover every entry and
plan all 9 categories, four pages

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Checked against constitution v1.11.0. With the project owner's approval, its design rules now cover budgets: red for spending above one,
"Copy" as an icon in rows, and the name of the budget in notifications.

| Principle | How the plan complies | Before research | After design |
|---|---|---|---|
| I. Safe Rust | Nothing needs `unsafe` | Pass | Pass |
| II. Explicit Error Handling | New code returns errors with `?`. Dates that would be out of range give `None`, not a panic. | Pass | Pass |
| III. Borrow Before Owning | Validation borrows the input. Sums borrow the days that were read. | Pass | Pass |
| IV. Descriptive Naming | Names state their purpose, such as `PlannedExpense`, `preview_budget`, and `find_next_range` | Pass | Pass |
| V. Test-First | Each step below starts with failing tests | Pass | Pass |
| VI. Complete Test Coverage Levels | Unit tests for dates, sums, validation, and components; integration tests that call every new command, migrate a database, and run the React app with mocked commands; end-to-end tests for each story | Pass | Pass |
| VII. User Interface Design | New parts are mapped to the rules in the [UI contract](./contracts/ui.md#design-rules) | Pass | Pass |
| Technology Stack | Rust decides every date range, number of days, status, order, and amount. React only shows them and sends what the user typed. | Pass | Pass |

## Project Structure

### Documentation (this feature)

```text
specs/005-plan-budgets/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── tauri-commands.md
│   └── ui.md
├── checklists/
│   ├── requirements.md
│   └── data-ux-speed.md
└── tasks.md                     # Created by /speckit-tasks
```

### Source Code (repository root)

New and changed files only. Unit tests sit beside the files they cover.

```text
src-tauri/
├── src/
│   ├── database.rs              # Changed: migration step 4
│   ├── error.rs                 # Changed: fields of the budget form, and which row an error is about
│   ├── pesos.rs                 # Changed: takes over the rules for an amount from entries/validation.rs
│   ├── names.rs                 # New: the rules for a name, moved out of accounts/validation.rs
│   ├── lib.rs, commands.rs      # Changed: four new commands
│   ├── accounts/validation.rs   # Changed: uses names.rs
│   ├── budgets/                 # New
│   │   ├── mod.rs
│   │   ├── model.rs             # A budget, its input, its progress, and the order of the list
│   │   ├── date_range.rs        # Presets, number of days, status, days left, and the next range
│   │   ├── validation.rs        # The form's values, and the preview while it is filled in
│   │   └── repository.rs        # Reads and changes budgets, and adds up entries per day
│   └── entries/
│       ├── validation.rs        # Changed: uses the shared rules for an amount
│       └── repository.rs        # Changed: the overview includes budgets, presets, and today
└── tests/
    ├── common/mod.rs            # Changed: calls the new commands
    ├── budgets.rs               # New: adding, refusing, editing, copying, deleting, and two windows
    ├── budget_progress.rs       # New: what counts, overlaps, and 1,000 random changes
    ├── migration.rs             # Changed: databases from before this feature
    ├── interruption.rs          # Changed: also stops while a budget is saved
    └── database.rs, large_history.rs   # Changed: rules of the new tables, and 100 budgets

tests/fixtures/                  # Changed: a budget, its input and preview, and an overview with budgets

src/
├── App.tsx                      # Changed: the Budget page, its dialogs, and reading again on a new day
├── theme.css                    # Changed: the width at which the home page has two columns
├── test-helpers.ts, api/        # Changed: types, commands, and the default answers in tests
├── format/date-time.ts          # Changed: a date without a time, and a date range
├── components/
│   ├── DateField.tsx            # New: one date, moved out of DateTimeField.tsx
│   ├── UsageBar.tsx             # New: how much of a plan is used
│   ├── SelectField.tsx          # Changed: also without a placeholder
│   ├── RowActions.tsx           # Changed: can also copy
│   ├── ListRow.tsx              # Changed: fits a narrow column
│   └── use-form.ts              # Changed: messages for a row, and lists of values
├── budgets/                     # New
│   ├── BudgetPage.tsx           # The list, and which categories are shown
│   ├── BudgetRow.tsx            # One budget with its actions
│   ├── BudgetTotals.tsx         # Remaining, spent, and received; also on the home page
│   ├── CategoryProgress.tsx     # One planned category; also on the home page
│   ├── BudgetForm.tsx, BudgetFormDialog.tsx
│   ├── PlannedExpenseFields.tsx # The rows of categories and amounts
│   ├── DeleteBudgetDialog.tsx
│   ├── BudgetOverview.tsx       # The home page's panel
│   └── describe-budget.ts       # Its dates, days, and status in words
├── entries/                     # Changed: EntryRow and OverviewSection fit a narrow column; use-overview.ts reads again on a new day
├── home/HomePage.tsx            # Changed: the row with both parts
└── navigation/                  # Changed: the page "Budget" and its button

tests/e2e/
├── budgets.e2e.ts               # New: Stories 1, 2, and 4
├── home-page.e2e.ts             # Changed: Story 3, and the 70% and 30%
├── support/                     # Changed: the budget form and rows
└── *.e2e.ts                     # Changed: navigation, WCAG, keyboard, layout, upgrade, and speed with budgets

README.md, CHANGELOG.md          # Changed: describe the feature
specs/002-home-page/, specs/003-manage-accounts/   # Changed: notes where they no longer hold, pointing here
```

**Structure Decision**: Keep the existing layout, with a `budgets` folder on each side like `accounts` and `entries`.

## Implementation Approach

Every step writes failing tests first, then the code. The app works after each step.

1. **Foundation**: The migration, the shared rules for names and amounts, date ranges, and budgets in the overview with all of their
   amounts. Nothing can create a budget yet.
2. **Story 1, planning**: Adding a budget, its preview, the form, the Budget page, and its button in the navigation bar.
   The page already has the plain lines for what is spent and received.
3. **Story 2, progress**: What is left, remaining, over, and not planned, bars, status, and days left on the Budget page.
4. **Story 3, home page**: The overview, the two columns, and entries in the narrow one.
5. **Story 4, correcting, copying, and deleting**: The other commands, the actions of a row, and the delete question.
6. **Final checks**: Layout, keyboard use, and WCAG 2.1 AA; 1,000 random changes; both time limits; every rule in
   `Designs/design.md`; and all three systems in CI.

## Risks

| Risk | Response |
|---|---|
| Many long budgets make every change slow | Tried on 11,000 rows in [research](./research.md#2-calculating-what-is-spent). Entries are read once as sums per day, not once per budget. A test has 100 budgets that all cover every entry and plan all 9 categories. Automatic tests also run on slower CI computers and without optimization, so the limits of SC-006 are confirmed as in the [quickstart](./quickstart.md#time-limits). |
| "Recently added" gets only about 218 pixels at the default window size | Rows arrange themselves by the width of their column. End-to-end tests use the longest names and largest amounts at the narrowest two-column width. |
| Two parts of the home page show the same loading error | Until everything is loaded, there is only one panel at full width, as today |
| Midnight passes while the app is open | The overview says for which day it was made. Opening a page or the form reads it again if that is no longer today. |
| Answers to the preview arrive out of order while the user types | Only the answer to the latest request is shown |
| The version before this one cannot open the changed database | It already refuses to and leaves the file as it is. The release notes already say so for this same release. |
| The larger icon buttons and the sidebar that covers narrow windows are not committed, and only 4 of the 14 end-to-end files ran on them | Run all tests on both before the first step, and commit them separately, so that failures are not mistaken for this feature's |

## Complexity Tracking

No new exceptions. The two of [003](../003-manage-accounts/plan.md#complexity-tracking) still apply to the same pages.
