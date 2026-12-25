# Quickstart: Validate Light Mode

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

All must pass on Windows, macOS, and Linux. The end-to-end tests open app windows one at a time. Close any Pocket window of your own first.

## Before opening your own entries with this version

This version changes the database without making a copy first. Versions without the light mode, including other branches, cannot open it afterwards. For
the checks below, use a separate data folder. A `npm run tauri dev` that is still running restarts by itself when the code changes, and then also changes its database.

## Manual scenarios

Start with an empty data folder:

```bash
POCKET_DATA_DIR=/path/to/an/empty/folder npm run tauri dev
```

| # | Action | Expected |
|---|---|---|
| 1 | Look at the navigation bar | Black and white as before. "Dark Mode" with a moon is directly above "Sakura Mode". |
| 2 | Add an account, an income, an expense, a budget with too little for that expense, and an overdue loan | As before this feature |
| 3 | Press "Dark Mode" | Everything is white with black text at once. The toggle says "Light Mode" and has a sun. The page stays, and there is no notification. |
| 4 | Open every page, a form, a list of options, a calendar, and a delete question, and save a form with an error | All are light. Income is green. The error, the overspending, and the delete button are red. |
| 5 | Turn on "Sakura Mode" | White and pink. The toggle above still says "Light Mode". Red is not to be mistaken for pink. |
| 6 | Press "Light Mode", then turn off "Sakura Mode" | Black and pink, and then black and white, both exactly as before this feature |
| 7 | In each of the four looks, close and reopen Pocket | It opens in that look, without another one first. In the light mode, not even the empty window is dark. |
| 8 | Collapse the bar, point at the upper icon at its bottom, and press it | The tooltip says the mode, and changes with the icon. The bar stays collapsed. |
| 9 | Reach the toggle with Tab, and press Space and then Enter | The mode switches both times, and focus stays visible on it |
| 10 | Make the window 360 by 480 pixels, open the bar, and press both toggles | Everything in the bar is in reach, and the bar stays open |
| 11 | Press both toggles many times quickly, then close and reopen Pocket | It opens in the look that was last on screen |
| 12 | Turn on less transparency in the system, and open a form in both light looks | The form is solid and light |
| 13 | With a screen reader, press the mode toggle | It says the new mode, and never "off" |

### Updating with a saved theme

Choose "Sakura Mode" in the version before this one, and open the same folder with this version. It is black and pink, the toggle says "Dark Mode", and all data is there.

### When the choice cannot be saved

With the app open, make the database refuse the change, and press both toggles:

```bash
sqlite3 /path/to/the/folder/pocket.db "CREATE TRIGGER refuse BEFORE UPDATE ON preferences BEGIN SELECT RAISE(ABORT, 'refused'); END;
CREATE TRIGGER refuse_first BEFORE INSERT ON preferences BEGIN SELECT RAISE(ABORT, 'refused'); END;"
```

The look switches, and the message from the [UI contract](./contracts/ui.md#text) is there once, above both toggles. At 768 by 480 and 360 by 480 pixels, it covers nothing. After dropping both triggers and another press, it is gone.

## Time limits

With an optimized build on the project owner's computer, and the large history from `tests/e2e/large-history.e2e.ts`:

| Action | Limit |
|---|---|
| Press either toggle on the Income/Expense page with 200 entries shown | The whole window has the new look within 0.1 seconds |
| Start the app in each light look | Home is complete within 2 seconds |

## With users

SC-001 needs at least 10 people who have not used the feature. Tell them only "make the app light, and then dark again", and not where the toggle is. Then ask which mode is on.
