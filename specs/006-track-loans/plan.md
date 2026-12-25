# Implementation Plan: Track Loans

**Branch**: `006-track-loans` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Summary

A new table has what the user entered about each loan. Borrowing, lending, and payments are saved as new types of entries that belong to a loan, so balances, lists, and the check that an
account has enough money keep working in the way they already do. What is paid, left, and due is calculated in Rust each time the pages are read. `get_overview` also returns the
loans, and the due dates and history of the one that is open. A budget can plan a loan like a category, and is filled in with what is due. See [research.md](./research.md) for the
reasoning.

`Designs/design.md` is binding for every part. [contracts/ui.md](./contracts/ui.md#design-rules) says how its rules are met and checked.

## Technical Context

**Language/Version**: TypeScript 7.1; Rust stable

**Primary Dependencies**: React 19, Tailwind CSS 4, Vite 8, Tauri 2.13, rusqlite 0.43, rusqlite_migration 2.9, chrono 0.4.
Nothing is added.

**Storage**: SQLite, accessed only from Rust. One migration step that adds two tables and moves the entries to one with more types.

**Testing**: Vitest 5 with React Testing Library, cargo test, WebdriverIO 10 with `@wdio/tauri-service` 2.0

**Target Platform**: Windows, macOS, and Linux desktops

**Project Type**: Desktop app

**Performance Goals**: Every change shows within 1 second, and the home page within 2 seconds of starting the app, with an optimized build on the project owner's
computer (SC-007)

**Constraints**: Works offline; no saved data may be lost or changed; usable from 360 pixels wide and 480 high; every rule in `Designs/design.md`

**Scale/Scope**: One user, 10,000 entries, 1,000 transfers, 20 accounts, 100 budgets, 100 loans with 100 payments each, up to 3,650 payments in one loan, five pages

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Checked against constitution v1.12.0. The project owner decided what a notification about a loan shows, and `Designs/design.md` now says so.

| Principle | How the plan complies | Before research | After design |
|---|---|---|---|
| I. Safe Rust | Nothing needs `unsafe` | Pass | Pass |
| II. Explicit Error Handling | New code returns errors with `?`. Due dates that no calendar has give `None`, which becomes a message, not a panic. | Pass | Pass |
| III. Borrow Before Owning | Validation borrows the input. Budgets borrow the due dates and sums that were read. | Pass | Pass |
| IV. Descriptive Naming | Names state their purpose, such as `list_due_dates`, `find_spending_limit`, and `rename_loan` | Pass | Pass |
| V. Test-First | Each step below starts with failing tests | Pass | Pass |
| VI. Complete Test Coverage Levels | Unit tests for due dates, amounts, validation, and components; integration tests that call every new command, migrate a database, and run the React app with mocked commands; end-to-end tests for each story | Pass | Pass |
| VII. User Interface Design | New parts are mapped to the rules in the [UI contract](./contracts/ui.md#design-rules). | Pass | Pass |
| Technology Stack | Rust decides every due date, amount, status, order, and balance. React only shows them and sends what the user typed. | Pass | Pass |

## Project Structure

### Documentation (this feature)

```text
specs/006-track-loans/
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
│   └── money-data-budgets.md
└── tasks.md                     # Created by /speckit-tasks
```

### Source Code (repository root)

New and changed files only. Unit tests sit beside the files they cover.

```text
Designs/design.md                # Already changed: what notifications show for loans
.specify/memory/constitution.md  # Already changed with it: version 1.12.0

src-tauri/
├── src/
│   ├── database.rs              # Changed: migration step 5
│   ├── dates.rs                 # New: reading and writing dates, moved out of budgets/
│   ├── error.rs                 # Changed: fields of the loan forms
│   ├── lib.rs, commands.rs      # Changed: eight new commands
│   ├── accounts/
│   │   ├── spending.rs          # New: whether an account has enough money, moved out of entries/validation.rs
│   │   ├── model.rs             # Changed: what uses an account
│   │   └── repository.rs        # Changed: balances with loans, and what uses an account
│   ├── entries/
│   │   ├── model.rs             # Changed: four types that belong to a loan
│   │   ├── validation.rs        # Changed: uses accounts/spending.rs, and refuses entries of a loan
│   │   └── repository.rs        # Changed: the overview includes loans and the open one
│   ├── loans/                   # New
│   │   ├── mod.rs
│   │   ├── model.rs             # A loan, its input, what is paid and left, and the order of the list
│   │   ├── schedule.rs          # Due dates and the amount of each payment
│   │   ├── validation.rs        # The values of both forms, and the preview
│   │   └── repository.rs        # Reads and changes loans and payments, with their entries
│   └── budgets/
│       ├── model.rs             # Changed: a planned expense is for a category or a loan; what is due and not planned
│       ├── date_range.rs        # Changed: presets with the loans that are due
│       ├── validation.rs        # Changed: loans as categories
│       └── repository.rs        # Changed: planned loans, and payments in the sums per day
└── tests/
    ├── common/mod.rs            # Changed: calls the new commands
    ├── loans.rs                 # New: adding, refusing, editing, renaming, deleting, and two windows
    ├── loan_payments.rs         # New: payments, balances, and 1,000 random changes
    ├── loans_in_budgets.rs      # New: what is due, planned, spent, copied, and deleted
    └── migration.rs, interruption.rs, database.rs, large_history.rs, budget_progress.rs   # Changed: also with loans

tests/fixtures/                  # Changed: a loan, its inputs, details, and preview; every entry has a loan ID; budgets with a loan

src/
├── App.tsx                      # Changed: the Loans page, its dialogs, and which loan is open
├── test-helpers.ts, api/        # Changed: types, commands, and the default answers in tests
├── format/peso.test.ts          # Changed: larger balances
├── components/
│   ├── ToggleSwitch.tsx         # New: on or off
│   ├── Notification.tsx         # Changed: can have a button that opens what it is about
│   ├── Dialog.tsx, FormDialog.tsx   # Changed: a control beside the title
│   └── TextField.tsx            # Changed: can ask for a number keyboard
├── loans/                       # New
│   ├── LoansPage.tsx            # The list or the open loan
│   ├── LoanRow.tsx              # One loan with its actions
│   ├── LoanDetailsView.tsx, DueDateList.tsx, LoanHistory.tsx
│   ├── LoanForm.tsx, LoanFormDialog.tsx
│   ├── PaymentForm.tsx, PaymentFormDialog.tsx
│   ├── DeleteLoanDialog.tsx, DeletePaymentDialog.tsx
│   ├── describe-loan.ts         # Its kind, due date, and what is paid in words
│   └── use-loan-preview.ts
├── entries/                     # Changed: rows for loans; use-overview.ts also asks for the open loan
├── budgets/
│   ├── BudgetForm.tsx           # Changed: loans in the rows
│   ├── fill-due-loans.ts        # New: which rows follow the dates
│   ├── use-due-loans.ts         # New: what is due in a custom range
│   ├── PlannedExpenseFields.tsx, BudgetRow.tsx, BudgetPage.tsx, BudgetOverview.tsx, describe-budget.ts   # Changed: labels of loans, and what is not planned
└── navigation/                  # Changed: the page "Loans" and its button

tests/e2e/
├── loans.e2e.ts                 # New: Stories 1, 2, 4, and 5
├── budgets.e2e.ts               # Changed: Story 3
├── support/                     # Changed: the loan forms, rows, and details
└── *.e2e.ts                     # Changed: navigation, WCAG, keyboard, layout, upgrade, and speed with loans

README.md, CHANGELOG.md          # Changed: describe the feature
specs/001-log-income-expenses/, specs/003-manage-accounts/, specs/004-edit-account-balance/, specs/005-plan-budgets/   # Changed: notes where they no longer hold, pointing here
```

**Structure Decision**: Keep the existing layout, with a `loans` folder on each side like `accounts`, `entries`, and `budgets`.

## Implementation Approach

Every step writes failing tests first, then the code. The app works after each step.

1. **Foundation**: The migration, the new types of entries in balances and lists, the shared rules for spending and dates, due dates and amounts, and loans
   in the overview. Nothing can create a loan yet.
2. **Story 1, installment loans**: Adding one, its preview, the form, the Loans page with its button in the navigation bar, and recording scheduled payments.
3. **Story 2, borrowing and lending**: The other kinds, the switch, loans dated today or earlier, payments of any amount, and their rows in the lists of entries.
4. **Story 3, budgets**: Loans as planned expenses, what is spent on them, filling in what is due, copies, and what is due and not planned.
5. **Story 4, details**: The open loan with its due dates and history, and moving there and back, also from a notification.
6. **Story 5, correcting**: Editing, renaming, deleting a payment, and deleting a loan, also when a budget plans it.
7. **Final checks**: Layout, keyboard use, and WCAG 2.1 AA; 1,000 random changes; the time limits; every rule in `Designs/design.md`; and all three systems in CI.

## Risks

| Risk | Response |
|---|---|
| The migration moves every entry a third time | Tried on 11,000 rows in [research](./research.md#2-changing-the-database): 26 milliseconds, and nothing changed. The migration and interruption tests get databases from every earlier step. |
| New types of entries appear where only the old ones were expected | Rust and TypeScript both report every place that does not handle a type. Queries are the exception, so each one that names types gets a test with all eight. |
| Many payments make every change slow | Sums are read once for all loans and budgets. A test has 100 budgets that cover 100 loans with 100 payments each. The limits of SC-007 are confirmed as in the [quickstart](./quickstart.md#time-limits). |
| The rows that a budget form fills in overwrite what the user typed | The rules are in one function without React, tested with every order of changes. |
| Answers for a custom range arrive out of order | Only the answer to the latest dates is used, and saving waits for it |
| Two windows record the same payment | Refused, because the form says what was left when it was opened |
| Changing the date of a loan moves money in a way that surprises the user | The form says what will happen to the balance before it is saved, for every valid date |
| The version before this one cannot open the changed database | It already refuses to and leaves the file as it is. The release notes already say so for this same release. |

## Complexity Tracking

No new exceptions. The two of [003](../003-manage-accounts/plan.md#complexity-tracking) still apply to the same pages.
