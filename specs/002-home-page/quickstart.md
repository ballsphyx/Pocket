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

## Start time

The 2-second limit in SC-002 is checked on the project owner's Linux computer, with no other Pocket window
open. This builds an optimized app that uses only the test data folder. It contains the test driver, so
never give it to users.

```bash
CARGO_TARGET_DIR="$PWD/src-tauri/target/speed" npx tauri build --no-bundle --features e2e \
  --config src-tauri/tauri.e2e.conf.json
POCKET_E2E_APP="$PWD/src-tauri/target/speed/release/pocket" npx wdio run tests/e2e/wdio.conf.ts \
  --spec tests/e2e/large-history.e2e.ts
```

## Manual scenarios

Start with an empty data folder, in a window at least 1000 pixels wide:

```bash
POCKET_DATA_DIR=/path/to/an/empty/folder npm run tauri dev
```

| # | Action | Expected |
|---|---|---|
| 1 | Open the app | Home page with ₱0.00 and an invitation to open Income/Expense. The full bar fills the left side, from the Pocket name down, and the page fills the rest. |
| 2 | Choose "Income/Expense" | The list and Log button open, and the page button turns solid white with a black icon and text |
| 3 | Log income of 2000, then an expense of 12.50 with a note, and choose the Pocket name | Home shows ₱1,987.50 above both entries under "Recently added", the expense first, without Edit or Delete |
| 4 | Log 10 more entries, then return home | Only the last 10 added are listed; the balance covers all 12 |
| 5 | Log an entry dated last year, then return home at once | It is first in the list with last year's date, and the balance changes. The notification stays for its 5 seconds. On Income/Expense the entry is last. |
| 6 | Press Log, then try to choose the Pocket name | Not possible until the form is closed |
| 7 | Edit one listed entry, delete another, and return home | Both changes are shown, and the edited entry has kept its place |
| 8 | Point at the button beside the Pocket name, then press it twice | A tooltip says what it will do. The bar shrinks smoothly to an icon and the page widens, then the bar returns. The button moves below the Pocket symbol and back. |
| 9 | Collapse the bar, point at the Income/Expense icon, and choose it | A tooltip says "Income/Expense". The page opens, the icon turns solid white, and the bar stays collapsed. |
| 10 | Point at the Pocket name | It gets a soft highlight and a tooltip that says "Go to home page" |
| 11 | Narrow the window to 360 pixels | No bar or strip is shown, its button is in the upper right corner, everything fits, and nothing scrolls sideways |
| 12 | Open the bar, then close it with Escape and with its button | The bar slides in, covers the whole window, and closes each time |
| 13 | Open the bar and choose the page that is already open | The bar closes and the page stays as it was |
| 14 | Widen the window again | The icon strip is shown, as it was left in step 9 |
| 15 | Do steps 2, 8, 9, and 12 with only the keyboard | Every step works, with visible focus and tooltips |
| 16 | Turn on reduced motion in the system and repeat steps 8 and 12 | The bar changes instantly |
| 17 | Turn on reduced transparency in the system, where available, and repeat step 8 | The tooltips are solid |
| 18 | Close and reopen the app in a wide window | Home page, with the full bar |
| 19 | Log an expense with a note of about 500 characters, then return home | The note takes up 2 lines and ends with "…". On Income/Expense it is in full. |
| 20 | With more than 100 entries, press "Show more" on Income/Expense, go home, and come back | The older entries are still listed, and the list starts at the top |
| 21 | Make the window as small as possible | It stops at 360 by 480 pixels, and everything can still be read and reached |
| 22 | In a window 360 pixels wide, log an entry and look at the top of the window | The notification appears just below the Pocket name. The Pocket name and the bar's button stay visible and can be pressed. |

See the [UI contract](./contracts/ui.md) for the exact behavior and the design rules to compare against, and
the [command contract](./contracts/tauri-commands.md) for the data.
