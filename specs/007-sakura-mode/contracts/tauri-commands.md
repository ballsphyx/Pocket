# Command Contract: Sakura Mode

> [008](../../008-light-mode/contracts/tauri-commands.md) replaced both commands by `get_look` and `set_look`.

This adds to the command contracts of the earlier features. All existing commands stay the same.

```ts
type Theme = "standard" | "sakura";
```

| Command | Arguments | Returns | Errors |
|---|---|---|---|
| `get_theme` (new) | None | `Theme` | `storage` |
| `set_theme` (new) | `{ theme: Theme }` | `null` | `storage` |

- `get_theme` returns `standard` when nothing was chosen yet.
- `set_theme` with the theme that is already saved changes nothing and is not an error.
- Any other value of `theme` is refused before the command runs, and nothing is saved.
- Both open the database when that has not happened yet, like every other command. If it cannot be opened, both return `storage` and leave the file as it is.
- Neither changes or returns anything else that is saved.
- When the app closes, every command that has already reached the database is finished first.

The frontend calls `get_theme` once, before it draws the app and before every other command. It calls `set_theme` only when no other `set_theme` is running.
