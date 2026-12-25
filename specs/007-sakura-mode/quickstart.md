# Quickstart: Validate Sakura Mode

These steps work once the feature is implemented. Setup, running the app, and the full list of checks are in the
[README](../../README.md).

## Automated checks

```bash
npm run typecheck
npm test
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
npm run test:e2e
```

All must pass on Windows, macOS, and Linux. The end-to-end tests open app windows one at a time.

## Before opening your own entries with this version

This version changes the database without making a copy first. Versions without Sakura Mode, including other branches, cannot open it afterwards. For
the checks below, use a separate data folder.

## Manual scenarios

Start with an empty data folder:

```bash
POCKET_DATA_DIR=/path/to/an/empty/folder npm run tauri dev
```

| # | Action | Expected |
|---|---|---|
| 1 | Look at the navigation bar | Black and white as before. "Sakura Mode" is at the bottom, and off. |
| 2 | Add an account, an income, an expense, a budget with too little for that expense, and an overdue loan | As before this feature |
| 3 | Turn on "Sakura Mode" | Everything is black and pink at once. The page stays, and there is no notification. |
| 4 | Open every page, a form, a delete question, and save a form with an error | All are black and pink. Income is green. The error, the overspending, and the delete button are red, and not to be mistaken for pink. |
| 5 | Close and reopen Pocket | Black and pink from the first moment, without a flash of white light. The toggle is on. |
| 6 | Collapse the bar, and point at the blossom at its bottom | It is filled. The tooltip says "Sakura Mode". |
| 7 | Press it | Black and white, exactly as in step 1. The blossom is an outline, and the bar stays collapsed. |
| 8 | Reach it with Tab, and press Space and then Enter | The theme switches both times, and focus stays visible on it |
| 9 | Make the window 360 by 480 pixels, open the bar, and press the toggle | Everything in the bar is in reach. The theme switches, and the bar stays open. |
| 10 | Press the toggle many times quickly, then close and reopen Pocket | It opens in the theme that was last on screen |
| 11 | Open the form for an account, and try to press the toggle | It cannot be reached until the form is closed |
| 12 | Turn on less transparency in the system, and open a form | The form is solid, in the colors of the theme |

### When the choice cannot be saved

With the app open, make the database refuse the change, and press the toggle:

```bash
sqlite3 /path/to/the/folder/pocket.db "CREATE TRIGGER refuse BEFORE INSERT ON preferences BEGIN SELECT RAISE(ABORT, 'refused'); END;"
```

The theme switches, and the message from the [UI contract](./contracts/ui.md#text) is above the toggle, or in the tooltip of the strip. After `DROP TRIGGER refuse` and another press, it is gone.

## Time limits

With an optimized build on the project owner's computer, and the large history from `tests/e2e/large-history.e2e.ts`:

| Action | Limit |
|---|---|
| Press the toggle on the Income/Expense page with 200 entries shown | The whole window has the new theme within 0.1 seconds |
| Start the app in the Sakura theme | Home is complete within 2 seconds |

## With users

SC-001 needs at least 10 people who have not used the feature. Tell them only "make the app black and pink, and then as it was", and not where the toggle is.
