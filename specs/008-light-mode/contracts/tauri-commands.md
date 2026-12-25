# Command Contract: Light Mode

`get_look` and `set_look` replace `get_theme` and `set_theme` of [007](../../007-sakura-mode/contracts/tauri-commands.md). All other commands stay the same.

```ts
type Theme = "standard" | "sakura";
type Mode = "dark" | "light";

interface Look {
  mode: Mode;
  theme: Theme;
}
```

| Command | Arguments | Returns | Errors |
|---|---|---|---|
| `get_look` | None | `Look` | `storage` |
| `set_look` | `{ look: Look, choice: number }` | `null` | `storage` |
| `set_window_mode` | `{ mode: Mode }` | `null` | `storage` never. If the system refuses, the command still succeeds, because the page has the right colors anyway. |

- `get_look` returns `dark` and `standard` for what was never chosen.
- `set_look` saves both or neither. Saving what is already saved changes nothing and is not an error.
- `choice` is higher for every later choice. If one with a higher number is already saved, `set_look` changes nothing and succeeds. So the last choice stays, in whatever order the commands get to the database.
- Any other value is refused before the command runs, and nothing is saved.
- `get_look` and `set_look` open the database when that has not happened yet. If it cannot be opened, both return `storage` and leave the file as it is.
- `set_window_mode` changes the background and theme of the window. It does not use the database.
- When the app closes, a `set_look` that has already reached the database is finished first.

The frontend calls `get_look` once, before it draws the app. It calls `set_look` for every choice without waiting for earlier ones, so that closing the app right after two choices keeps both. It calls `set_window_mode` once the page has drawn a new mode, because the page works out all its colors again when the window changes.

## Before the page loads

Rust sets `window.POCKET_MODE` to `"dark"` or `"light"` before any script of the page runs. `public/mark-mode.js` marks the root element with it, or with `dark` when it is missing, as in tests.
If `get_look` then says something else, that wins.
