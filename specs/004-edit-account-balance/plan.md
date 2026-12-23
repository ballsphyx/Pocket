# Implementation Plan: Edit Account Balances

**Branch**: `004-edit-account-balance` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary

The form for editing an account gets a balance field. Saving a different balance records the difference as a "balance
adjustment", so balances are still calculated and never stored. An adjustment is a fourth kind of row in the `entries`
table, because it appears in both lists and can be deleted like the others. This needs one more migration step.
Cards on the home page become buttons that open the Accounts page with focus on their account. See
[research.md](./research.md) for the reasoning.

`Designs/design.md` is binding for every part. [contracts/ui.md](./contracts/ui.md#design-rules) says how its rules are
met and checked.

## Technical Context

**Language/Version**: TypeScript 7.1; Rust stable

**Primary Dependencies**: React 19, Tailwind CSS 4, Vite 8, Tauri 2.13, rusqlite 0.43, rusqlite_migration 2.9.
Nothing is added.

**Storage**: SQLite, accessed only from Rust. One migration step that replaces the `entries` table.

**Testing**: Vitest 5 with React Testing Library, cargo test, WebdriverIO 10 with `@wdio/tauri-service` 2.0

**Target Platform**: Windows, macOS, and Linux desktops

**Project Type**: Desktop app

**Performance Goals**: A changed balance shows everywhere within 1 second (SC-006). The start stays within the 2 seconds of
003 SC-007, including the first start with the migration.

**Constraints**: Works offline; no saved data may be lost or changed; usable from 360 pixels wide and 480 high; every rule
in `Designs/design.md`

**Scale/Scope**: One user, 10,000 entries, 1,000 transfers, 20 accounts, three pages

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Checked against constitution v1.8.0, whose design rules now also cover notifications about balance adjustments.

| Principle | How the plan complies | Before research | After design |
|---|---|---|---|
| I. Safe Rust | Nothing needs `unsafe` | Pass | Pass |
| II. Explicit Error Handling | New code returns errors with `?`. A refused balance is a `validation` error. | Pass | Pass |
| III. Borrow Before Owning | Validation borrows the input and the saved accounts, as before | Pass | Pass |
| IV. Descriptive Naming | Names state their purpose, such as `BalanceAdjustment` and `validate_account_edit`. A function whose behavior changes is renamed. | Pass | Pass |
| V. Test-First | Each step below starts with failing tests | Pass | Pass |
| VI. Complete Test Coverage Levels | Unit tests for validation and components; integration tests that call every changed command, migrate a database, and run the React app with mocked commands; end-to-end tests for each story | Pass | Pass |
| VII. User Interface Design | New parts are mapped to the rules in the [UI contract](./contracts/ui.md#design-rules). No new exception. | Pass | Pass |
| Technology Stack | Rust decides whether a balance changed, whether it is valid, and what the difference is. React only shows and sends what the user typed. | Pass | Pass |

## Project Structure

### Documentation (this feature)

```text
specs/004-edit-account-balance/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── tauri-commands.md
│   └── ui.md
├── checklists/
│   └── requirements.md
└── tasks.md                     # Created by /speckit-tasks
```

### Source Code (repository root)

New and changed files only. Unit tests sit beside the files they cover.

```text
src-tauri/
├── src/
│   ├── database.rs              # Changed: migration step 3
│   ├── error.rs                 # Changed: the field `accountBalance`
│   ├── pesos.rs, lib.rs         # New: reads and writes pesos; moved out of entries/validation.rs
│   ├── commands.rs              # Changed: `update_account` also takes a balance
│   ├── accounts/
│   │   ├── model.rs             # Changed: the input of an edit, and what is said about an account in use
│   │   ├── validation.rs        # Changed: the balance of an edited account
│   │   └── repository.rs        # Changed: records the adjustment, and counts them in balances and use
│   └── entries/
│       ├── model.rs             # Changed: a kind for balance adjustments
│       ├── validation.rs        # Changed: refuses to make or edit one as an entry
│       └── repository.rs        # Changed: reads them, and shares how a row is added
└── tests/
    ├── common/mod.rs            # Changed: `update_account` with a balance
    ├── balance_adjustments.rs   # New: changing, refusing, undoing, and two windows
    ├── migration.rs             # Changed: databases from before this feature
    ├── interruption.rs          # Changed: also stops while a name and balance are saved
    └── *.rs                     # Changed: database rules, accounts in use, 1,000 random changes, 10,000 entries

tests/fixtures/                  # Changed: an adjustment and the input of an edit, shared by Rust and TypeScript tests

src/
├── App.tsx                      # Changed: opens Accounts at an account; confirms a new balance
├── test-helpers.ts, api/        # Changed: types, commands, and the default answers in tests
├── format/peso.ts               # Changed: a difference with its sign, and a negative balance in a field
├── components/
│   ├── Button.tsx               # Changed: a variant for a whole card
│   ├── Balance.tsx              # Changed: can be inside a button
│   └── ListRow.tsx              # Changed: can receive focus
├── accounts/
│   ├── AccountCards.tsx         # Changed: each card is a button
│   ├── AccountsPage.tsx         # Changed: knows at which account it was opened
│   ├── AccountRow.tsx           # Changed: can receive focus
│   ├── AccountForm.tsx          # Changed: the balance, only when editing
│   └── AccountFormDialog.tsx    # Changed: passes it on
├── home/HomePage.tsx            # Changed: passes on which card was pressed
└── entries/                     # Changed: EntryRow, DeleteEntryDialog, NotifiedAmount, and describe-entry.ts
                                 # know adjustments; the entry form cannot be given one

tests/e2e/
├── edit-balance.e2e.ts          # New: Stories 1 to 3
├── support/                     # Changed: the balance field and the cards
└── *.e2e.ts                     # Changed: tab order, WCAG, and layout with the cards, the field, and adjustments

README.md, CHANGELOG.md          # Changed: describe the feature
specs/003-manage-accounts/       # Changed: a note in the contracts and data model that no longer hold, pointing here
```

**Structure Decision**: Keep the existing layout. The only new source file is `pesos.rs`, because accounts and entries now
both read amounts that users type.

## Implementation Approach

Every step writes failing tests first, then the code. The app works after each step.

1. **Foundation**: The migration, the new kind of row in Rust and TypeScript, balances and use that include it, and
   `pesos.rs`. Nothing can create an adjustment yet. Rows of the lists already show one, so that Story 1 never leads to a
   row that cannot be drawn.
2. **Story 1, correcting a balance**: `update_account` with a balance, the field in the form, and the confirmation.
3. **Story 2, from the home page**: The card as a button, and focus on the account.
4. **Story 3, seeing and undoing**: Deleting an adjustment, its question and notification, and the message for an account
   that adjustments use.
5. **Final checks**: Layout, keyboard use, and WCAG 2.1 AA; 1,000 random changes; both time limits; every rule in
   `Designs/design.md`; and all three systems in CI.

## Risks

| Risk | Response |
|---|---|
| The migration replaces the table with the user's real records | One transaction, tried on 11,000 rows in [research](./research.md#2-changing-the-table). Tests compare every value before and after, and after a stop halfway. |
| The version before this one cannot open the changed database | It already refuses to and leaves the file as it is. The release notes say so for this same release. |
| A name is saved in one window while the balance changed in another | Rust compares the typed balance with the one that the form opened with, and leaves it alone when they are the same (FR-004) |
| Focus on an account is not visible after a mouse press, because browsers hide it then | The row shows it for any kind of focus. An end-to-end test presses with the mouse and checks the outline. |
| Tests expect no buttons on the home page | They are changed on purpose, together with FR-021 of 003 |
| Existing code treats everything that is not a transfer as income or an expense | The TypeScript types make each such place an error until it handles adjustments, and Rust's `match` does the same |

## Complexity Tracking

No new exceptions. The two of [003](../003-manage-accounts/plan.md#complexity-tracking) still apply to the same pages.
