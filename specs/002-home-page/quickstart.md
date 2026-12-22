# Quickstart: Validate the Home Page

These steps work once the feature is implemented. Setup, running the app, and the full list of checks are
in the [README](../../README.md).

## Automated checks

```bash
npm run typecheck
npm test
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
npm run test:e2e
```

All must pass on Windows, macOS, and Linux. The end-to-end tests open app windows one at a time.

## Manual scenarios

Start with an empty data folder, in a window at least 1000 pixels wide:

```bash
POCKET_DATA_DIR=/path/to/an/empty/folder npm run tauri dev
```

| # | Action | Expected |
|---|---|---|
| 1 | Open the app | Home page with ₱0.00 and an invitation to open Income/Expense. The bar is on the left with one button. |
| 2 | Choose "Income/Expense" | The form and list open, and the button turns solid white with black text |
| 3 | Log income of 2000, then an expense of 12.50 with a note, and choose the Pocket name | Home shows ₱1,987.50 and both entries under "Recently added", the expense first, without Edit or Delete |
| 4 | Log 10 more entries, then return home | Only the last 10 added are listed; the balance covers all 12 |
| 5 | Log an entry dated last year, then return home | It is first in the list with last year's date, and the balance changes. On Income/Expense it is last. |
| 6 | Type an amount and fill in only the date's month, go home, and come back | Both are still there |
| 7 | Edit one listed entry, delete another, and return home | Both changes are shown, and the edited entry has kept its place |
| 8 | Press the button beside the Pocket name twice | The bar disappears and the page widens, then the bar returns. The button does not move. |
| 9 | Hide the bar and change page | It stays hidden |
| 10 | Narrow the window to 360 pixels | The bar is hidden, everything fits, and nothing scrolls sideways |
| 11 | Open the bar, then close it with Escape, by pressing outside it, and with its button | It opens over a dimmed page and closes each time |
| 12 | Open the bar and choose "Income/Expense" | The page opens and the bar closes |
| 13 | Widen the window again | The bar returns to how it was left in step 9 |
| 14 | Do steps 2, 8, and 11 with only the keyboard | Every step works, except pressing outside, with visible focus |
| 15 | Turn on reduced transparency in the system, where available, and repeat step 11 | The bar is solid |
| 16 | Close and reopen the app | Home page, with the bar shown |

See the [UI contract](./contracts/ui.md) for the exact behavior and the design rules to compare against, and
the [command contract](./contracts/tauri-commands.md) for the data.
