# Implementation Plan: Manage Accounts

**Branch**: `003-manage-accounts` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary

Add accounts (cash, e-wallet, bank) that every entry belongs to, and transfers between them. A new Accounts page
manages them, and the home page shows the first 4 beside the Total Balance. The Log form gets an account and a third
type, "Transfer". Transfers are stored in the same table as income and expenses, because both lists show them
together. The existing `get_overview` command also returns the accounts, so every page keeps showing one consistent
result. The first start moves existing entries into an account named "Cash". See [research.md](./research.md) for the
reasoning.

`Designs/design.md` is binding for every part. [contracts/ui.md](./contracts/ui.md#design-rules) says how its rules are
met and checked.

## Technical Context

**Language/Version**: TypeScript 7.1; Rust stable

**Primary Dependencies**: React 19, Tailwind CSS 4, Vite 8, Tauri 2.13, rusqlite 0.43, rusqlite_migration 2.9.
Nothing is added.

**Storage**: SQLite, accessed only from Rust. One new table and one migration of the existing one.

**Testing**: Vitest 5 with React Testing Library, cargo test, WebdriverIO 10 with `@wdio/tauri-service` 2.0

**Target Platform**: Windows, macOS, and Linux desktops

**Project Type**: Desktop app

**Performance Goals**: Every saved change shows in all balances within 1 second, and the home page within 2 seconds of
starting an optimized build on the project owner's computer. Toggling the navigation bar stays smooth.

**Constraints**: Works offline; no saved entry may be lost; usable from 360 pixels wide and 480 high; every rule in
`Designs/design.md`

**Scale/Scope**: One user, 10,000 entries, 1,000 transfers, 20 accounts, three pages

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Checked against constitution v1.7.0.

| Principle | How the plan complies | Before research | After design |
|---|---|---|---|
| I. Safe Rust | Nothing needs `unsafe` | Pass | Pass |
| II. Explicit Error Handling | New code returns errors with `?`. An account in use is a `CommandError` of its own, not a panic. | Pass | Pass |
| III. Borrow Before Owning | Validation borrows the input and the list of accounts. Queries borrow the connection. | Pass | Pass |
| IV. Descriptive Naming | Names state their purpose, such as `read_accounts` and `validate_account_input`. `EntriesSection` and `EntryTypeSwitch` are renamed because what they do changes. | Pass | Pass |
| V. Test-First | Each step below starts with failing tests | Pass | Pass |
| VI. Complete Test Coverage Levels | Unit tests for validation and each component; integration tests that call every command, migrate an old database, and run the whole React app with mocked commands; end-to-end tests for each story | Pass | Pass |
| VII. User Interface Design | New parts are mapped to the rules in the [UI contract](./contracts/ui.md#design-rules). Two existing exceptions also apply to the new page and to transfers. | Pass | Pass, with the exceptions |
| Technology Stack | Rust validates, calculates balances, and decides whether an account can be deleted. React only shows the results. | Pass | Pass |

## Project Structure

### Documentation (this feature)

```text
specs/003-manage-accounts/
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
└── tasks.md                     # Created by /speckit-tasks
```

### Source Code (repository root)

New and changed files only. Unit tests sit beside the files they cover.

```text
src-tauri/
├── src/
│   ├── database.rs              # Changed: migration step 2, and foreign keys turned on
│   ├── error.rs                 # Changed: `inUse`, and the new fields
│   ├── commands.rs, lib.rs      # Changed: three commands for accounts
│   ├── accounts/                # New: model, validation, and repository, like `entries/`
│   └── entries/
│       ├── model.rs             # Changed: accounts, and transfers without a category
│       ├── validation.rs        # Changed: the accounts of an entry, and what an edit may change
│       └── repository.rs        # Changed: the new columns; the overview reads the accounts
└── tests/
    ├── common/mod.rs            # Changed: adds an account, and calls the new commands
    ├── accounts.rs              # New: adding, editing, deleting, and refusing
    ├── transfers.rs             # New: balances, both lists, and refused changes
    ├── migration.rs             # New: databases from before this feature
    ├── interruption.rs          # Changed: also stops during transfers and changes to accounts
    └── *.rs                     # Changed: entries have an account; 10,000-entry checks cover all of it

tests/fixtures/                  # Changed: accounts and transfers, shared by Rust and TypeScript tests

src/
├── App.tsx                      # Changed: the Accounts page, and dialogs for accounts
├── api/                         # Changed: types, commands, and the default answers in tests
├── components/
│   └── ChoiceSwitch.tsx         # New: replaces entries/EntryTypeSwitch.tsx
├── navigation/
│   ├── pages.ts                 # Changed: the Accounts page
│   └── NavigationBar.tsx        # Changed: a second page button
├── home/HomePage.tsx            # Changed: account cards beside or below the Total Balance
├── accounts/                    # New
│   ├── AccountCards.tsx         # On the home page
│   ├── AccountsPage.tsx
│   ├── AccountRow.tsx
│   ├── AccountForm.tsx
│   ├── AccountFormDialog.tsx
│   ├── DeleteAccountDialog.tsx
│   └── describe-account.ts      # Labels and icons of the types, and finding an account by ID
└── entries/
    ├── OverviewSection.tsx      # Renamed from EntriesSection.tsx
    ├── IncomeExpensePage.tsx    # Changed: asks for an account first when there is none, and shows no button until that is known
    ├── EntryForm.tsx            # Changed: account, transfers, and switching between them
    ├── EntryRow.tsx             # Changed: the account, and transfers
    └── *.tsx, describe-entry.ts # Changed: dialogs and notifications know transfers

tests/e2e/
├── accounts.e2e.ts              # New: Stories 1, 3, and 5
├── transfers.e2e.ts             # New: Story 4
├── upgrade.e2e.ts               # New: opens a database from before this feature
├── support/                     # Changed: starts with one account by default, or with none
└── *.e2e.ts                     # Changed: entries with accounts; layout, accessibility, and 10,000-entry checks
                                 # also cover the new page and forms

README.md                        # Changed: describes accounts and transfers
CHANGELOG.md                     # New: the release notes that FR-017 requires
specs/001-*, specs/002-*         # Changed: a note in the contracts that no longer hold, pointing here
```

**Structure Decision**: Keep the existing layout. Accounts get a folder of their own beside `entries/`, in Rust and in
React.

## Implementation Approach

Every step writes failing tests first, then the code. The app works after each step.

1. **Foundation**: The migration, the account columns in Rust, and `accounts` in the overview. Existing tests get one
   account. Until Story 2, the form saves to the first account without showing it. Until Story 1, a new
   installation has no account, so nothing can be logged in it.
2. **Story 1, adding accounts**: The commands to add accounts, `ChoiceSwitch`, the Accounts page, its form, and its
   button in the navigation bar.
3. **Story 2, entries with an account**: The account field, the account in every row and in the delete question, and the
   Income/Expense page without accounts.
4. **Story 3, home page**: The cards, the two layouts, "See more", and "Go to Accounts" without accounts.
5. **Story 4, transfers**: The third type in the form, "From" and "To", rows, dialogs, and notifications.
6. **Story 5, editing and deleting accounts**: Editing, the delete question, and the explanation for an account in use.
7. **Final checks**: Layout, keyboard use, and WCAG 2.1 AA on all pages and forms; both time limits; a smooth navigation
   bar; every rule in `Designs/design.md`; and all three systems in CI.

Release all stories together. Users cannot go back to an older version after the migration, so it must only reach them
with everything it is for.

## Risks

| Risk | Response |
|---|---|
| The migration changes the user's real records | One transaction, tried on 10,000 entries. Tests compare every value before and after, with none, one, and many entries, and after a stop halfway. By the user's decision, no copy is made first. |
| An older version cannot open the changed database | It already refuses to, and leaves the file as it is. The release notes say so, and explain "Cash" (FR-017). |
| Many existing tests log entries without an account | Test helpers start with one account, which the form then chooses by itself. What the tests expect does not change. |
| Balances could stop adding up to the Total Balance | The total is the sum of the accounts. A test makes at least 1,000 random changes and compares every balance with a separate calculation after each (SC-004). |
| Large balances and long names do not fit the small cards | Balances wrap and names are shortened. Checked at 360 pixels with the largest values. |
| Changing the layout of the home page could make the navigation bar stutter again | The existing check that the page is laid out only once is also run on the home page with accounts |
| Animations are off on some CI computers | New tests wait for the final state, and never need movement to be seen |

## Complexity Tracking

Both exceptions already exist and are extended to this feature.

| Exception | Why needed | Simpler compliant alternative rejected because |
|---|---|---|
| The Accounts page has no visible page heading. `Designs/design.md` says that page headings must be the most prominent. Screen readers still get a level 1 heading. | The user decided in 002 that pages do not show their name as a heading. The marked button in the navigation bar shows which page is open. | One page with a visible heading would look different from the other two |
| Notes of transfers are shortened to 2 lines on the home page but shown in full on Income/Expense. The same kind of element must look the same on every screen. | The user decided this in 002 for entries, and transfers are in the same lists | Full notes for transfers only would make rows in one list follow two rules |
