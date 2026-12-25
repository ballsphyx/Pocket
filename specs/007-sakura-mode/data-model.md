# Data Model: Sakura Mode

This adds to the data models of the earlier features. No existing table, column, or row changes.

## Theme choice

SQLite table `preferences`, for the whole app on this device.

| Column | Meaning | Rule |
|---|---|---|
| `id` | Keeps the table at one row | Always 1 |
| `theme` | `standard` or `sakura` | Required, and one of these two |

`CHECK` constraints cover both rules as a second line of defence.

- **No row** means that the user never chose, and is the same as `standard`. New installations and updated ones start this way.
- **Saving** adds the row or replaces its value, in one statement.
- It has no link to any entry, account, budget, or loan.

## Migration

Step 6 creates `preferences`, empty. It reads and moves nothing, so it takes the same time for any number of entries. If it fails, the database stays at version 5, unchanged.

## State in the frontend

| State | Meaning |
|---|---|
| Theme | The one on screen. Starts with the saved one. |
| Choice to save | The latest choice while an earlier one is still being saved |
| Could not be saved | Whether the last save failed. Gone after the next one that works. |

```text
            press the toggle
standard  <------------------>  sakura       at once, whether or not saving works
```

Both start as `standard` when the saved choice cannot be read.
