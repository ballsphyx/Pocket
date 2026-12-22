# Quickstart: Validate Log Income and Expenses

These commands work once the feature is implemented. The scripts are created during setup.

## Prerequisites

- Rust stable and Node.js 24 or later with npm
- [Tauri's system packages](https://v2.tauri.app/start/prerequisites/) for your operating system

## Run

```bash
npm install
npm run tauri dev
```

Set `POCKET_DATA_DIR` to an empty folder to try the app without touching real entries. Only debug
builds read this variable.

## Automated checks

| Command | Checks |
|---|---|
| `npm run typecheck` | TypeScript types |
| `npm test` | Frontend unit and integration tests |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Rust rules, including `unwrap()` and `unsafe` |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Rust unit and integration tests |
| `npm run test:e2e` | Builds the test version of the app and runs the user journeys |

All must pass on Windows, macOS, and Linux.

## Manual scenarios

Start with an empty data folder.

| # | Action | Expected |
|---|---|---|
| 1 | Open the app | Balance ₱0.00 and an invitation to log the first entry |
| 2 | Type 2000 as income, Salary, and save | The field shows ₱ and 2,000 while typing. Listed as income; balance ₱2,000.00 |
| 3 | Log an expense of 12.50, Food, with a note | Listed with its note; balance ₱1,987.50 |
| 4 | Save with no amount or category | A message on each; nothing saved |
| 5 | Set the date to tomorrow and save | Rejected; values kept |
| 6 | Set a date but no time and save | Rejected, asking for both or neither |
| 7 | Log an expense for yesterday at 18:30 | Listed below today's entries |
| 8 | Edit the 12.50 expense to 20 | Balance falls by ₱7.50 |
| 9 | Delete an entry, cancel, then delete and confirm | Kept after cancelling, removed after confirming |
| 10 | Log an expense larger than the balance | Saved; balance shown with a minus sign |
| 11 | Restart the app | Entries and balance unchanged |
| 12 | Narrow the window to 360 pixels | Everything usable, with no sideways scrolling |
| 13 | Edit an entry, clear its date and time, and save | Original date and time kept |
| 14 | Change something in an edit, then press Escape | Asked whether to discard the changes |
| 15 | Log, edit, and delete using only the keyboard | Every step possible, with visible focus |

See [data-model.md](./data-model.md) for the rules and [contracts/](./contracts/) for the interfaces.
