# Pocket

A desktop app for logging your income and expenses in Philippine pesos. It shows your Total Balance
and keeps every entry on your own computer.

Pocket runs on Windows, macOS, and Linux. It is built with Tauri, Rust, React, and SQLite.

## Set up

You need:

- Rust stable
- Node.js 24 or later, with npm
- [Tauri's system packages](https://v2.tauri.app/start/prerequisites/) for your operating system

Then install the other packages:

```bash
npm install
```

## Run

```bash
npm run tauri dev
```

To try the app without touching your real entries, keep them in another folder:

```bash
POCKET_DATA_DIR=/path/to/an/empty/folder npm run tauri dev
```

Only debug and test builds read `POCKET_DATA_DIR`. A release build always uses the app's own data
folder, where the entries are in `pocket.db`.

To build the app for release:

```bash
npm run tauri build
```

## Test

| Command | What it checks |
|---|---|
| `npm run typecheck` | TypeScript types |
| `npm test` | The frontend, with Rust's answers replaced by examples |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Rust rules, including no `unwrap()` outside tests |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Rust, including the commands and the database |
| `npm run test:e2e` | The whole app: builds a test version and uses it as a person would |

The end-to-end tests open the app's window on your screen, one at a time, and close each before
opening the next. Leave the window alone while they run. They keep their entries in
`tests/e2e/.data`, never in your own data folder.

On Linux without a screen, use a virtual one: `xvfb-run --auto-servernum npm run test:e2e`.

GitHub Actions runs every check on all three systems. It also confirms that a release build does not
contain the test driver.

## Find your way around

| Folder | Contents |
|---|---|
| `src/` | The React screen. It shows data and collects input, and leaves every rule to Rust |
| `src-tauri/src/` | The rules for entries, the database, and the commands that the screen calls |
| `src-tauri/tests/` | Rust tests that call the commands |
| `tests/e2e/` | End-to-end tests |
| `tests/fixtures/` | Examples that keep the Rust and TypeScript types the same |
| `Designs/` | The rules for how the app looks, in `design.md`, and the images they are based on |
| `specs/` | What each feature must do, and why it is built this way |

The project's rules for code and tests are in
[.specify/memory/constitution.md](.specify/memory/constitution.md).
