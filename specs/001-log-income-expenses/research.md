# Research: Log Income and Expenses

Versions were checked against npm and crates.io on 2026-12-23.

## 1. Application framework

- **Decision**: Tauri 2.13 (stable), with React 19, TypeScript 7, Vite 8, and Tailwind CSS 4. npm is
  the package manager.
- **Rationale**: The constitution sets the stack. Tauri 3 is still in alpha. npm is already installed.
- **Alternatives considered**: Tauri 3 alpha (unstable); pnpm or bun (an extra tool for no gain here).

## 2. SQLite access

- **Decision**: `rusqlite` 0.43 with its `bundled` feature, and `rusqlite_migration` 2.9. One
  connection is held behind a mutex and commands run off the UI thread.
- **Rationale**: All database access stays in Rust, as the constitution requires. `bundled` gives all
  three systems the same SQLite version. `rusqlite_migration` 2.9 requires `rusqlite` 0.43, so the
  newer 0.44 cannot be used yet.
- **Alternatives considered**: `tauri-plugin-sql` (exposes queries to the frontend, which the
  constitution forbids); `sqlx` (async pool and build-time query setup that one local user does not
  need).

## 3. Storing money

- **Decision**: Whole centavos in a 64-bit integer. The form sends the amount as text and Rust parses
  it without floating point.
- **Rationale**: Balances are exact (FR-016) and excess decimals can be rejected, not rounded.
- **Limit**: The frontend receives centavos as a JavaScript number, exact up to about ₱90 trillion.
  At 10,000 entries of the maximum amount the total is about ₱10 trillion.
- **Alternatives considered**: Floating point (rounding errors); a decimal library (unneeded with one
  two-decimal currency).

## 4. Storing date and time

- **Decision**: Local wall-clock text, `YYYY-MM-DDTHH:MM`, with no time zone. Ties are ordered by
  newest ID first. Rust reads the clock through `chrono`, and the core logic takes "now" as an
  argument.
- **Rationale**: The recorded value must not change when the time zone does. This format sorts
  correctly as text. Passing "now" in makes the future-date rule testable.
- **Consequence**: After travelling to an earlier time zone, a recent entry can briefly count as
  being in the future. An edit therefore accepts the entry's own unchanged date and time.
- **Alternatives considered**: UTC timestamps (displayed values shift with the time zone).

## 5. Date and time input

- **Decision**: Separate date and time fields, both sent to Rust as text. Rust accepts both or
  neither.
- **Rationale**: A single combined field reports an incomplete value as empty, which would silently
  save the current time. Separate fields let the app detect a missing half. Each field's browser
  "bad input" state must also block saving.
- **To verify early**: How WebKitGTK on Linux renders these fields. If it falls back to plain text,
  format hints are shown, and Rust's validation still applies.
- **Alternatives considered**: One `datetime-local` field; a date picker library (more weight and
  styling work, kept as a fallback).

## 5a. Amount input

- **Decision**: A text field with a fixed ₱ beside it. The frontend adds commas on each change and
  keeps the cursor beside the same digit. It sends the text as shown, and Rust parses it.
- **Rationale**: Grouping digits is presentation, so it belongs in the frontend. Rust still decides
  whether the amount is valid.
- **To test**: Typing, deleting across a comma, editing the middle, and pasting.
- **Alternatives considered**: An input mask library (a dependency for one field); a number field
  (cannot show commas).

## 6. Fixed categories

- **Decision**: Rust enums, stored as text keys and offered to the frontend by a command.
- **Rationale**: One source of truth, and invalid combinations are rejected in Rust. A later feature
  can move them to a table with a migration.
- **Alternatives considered**: A categories table now (nothing would manage it).

## 7. Reading the list and balance

- **Decision**: One `get_overview` command returns the newest entries, whether more exist, and the
  balance, all read in one transaction. The list starts at 100 entries with a "Show more" button. The
  frontend calls it again after each change.
- **Rationale**: The list and balance can never disagree. The balance is calculated from entries and
  never stored. Limiting rows keeps the screen fast.
- **Alternatives considered**: A stored running balance (can drift); list virtualization (extra
  dependency); updating the balance in the frontend (duplicates business logic).

## 8. Errors across the Rust and TypeScript boundary

- **Decision**: `thiserror` types serialized as a tagged object. Validation returns every invalid
  field at once. Types are written by hand on each side and checked against shared JSON fixtures.
- **Rationale**: SC-005 requires a message for each invalid field. Fixtures catch drift between the
  two sides.
- **Alternatives considered**: `tauri-specta` (still a release candidate).

## 9. Testing

- **Decision**:
  - Unit: `cargo test`, and Vitest with React Testing Library.
  - Integration: Tauri's mock runtime with a temporary SQLite file, and the full React screen with
    Tauri's IPC mocks.
  - End-to-end: WebdriverIO 10 with `@wdio/tauri-service` 2.0, using its embedded provider.
- **Rationale**: The official `tauri-driver` supports only Windows and Linux on desktop. The embedded
  provider also covers macOS, without a paid service, so one suite can check FR-022.
- **Safeguard**: The embedded driver plugin can control the app. It is compiled only with an `e2e`
  Cargo feature and its own config file, and MUST never be in a release build.
- **To verify during setup**: The plugin's permission identifier, because its documentation pages
  disagree. `driverProvider: 'embedded'` must be set explicitly for Windows and Linux.
- **Alternatives considered**: `tauri-driver` (no macOS); the CrabNebula driver (needs an API key);
  Playwright against the web page alone (does not test the real app).
- **Sources**: [Tauri WebDriver docs](https://v2.tauri.app/develop/tests/webdriver/),
  [WebdriverIO platform support](https://webdriver.io/docs/desktop-testing/tauri/platform-support),
  [WebdriverIO plugin setup](https://webdriver.io/docs/desktop-testing/tauri/plugin-setup),
  [WebdriverIO configuration](https://webdriver.io/docs/desktop-testing/tauri/configuration)

## 10. Scale and data protection

The spec leaves these open. These are planning defaults, not user decisions.

- **Scale**: 10,000 entries, about nine years at three entries a day.
- **Data protection**: The database is an unencrypted file in the user's app data folder, protected
  by their device login. Encryption would need key management and a recovery story. Amounts and notes
  MUST NOT be written to logs.
