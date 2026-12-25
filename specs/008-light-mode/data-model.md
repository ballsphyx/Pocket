# Data Model: Light Mode

This adds to the [data model of 007](../007-sakura-mode/data-model.md). No other table changes.

## Look

SQLite table `preferences`, still with at most one row.

| Column | Meaning | Rule |
|---|---|---|
| `id` | Keeps the table at one row | Always 1 |
| `theme` | `standard` or `sakura` | Required, and one of these two |
| `mode` (new) | `dark` or `light` | Required, one of these two, and `dark` unless stated |

`CHECK` constraints cover all rules as a second line of defence.

- **No row** is the same as `standard` and `dark`.
- **Saving** writes both values in one statement, adding the row if there is none.

## Migration

Step 7 adds the column. A row that exists keeps its theme and gets `dark`. No other table is read or changed, so it takes the same time for any number of entries. If it fails, the database stays at version 6, unchanged.

## Reading before the window exists

Only `mode` is read, from the file as it is. The result is dark when there is no file, row, or column, when the value is unknown, or when the file cannot be read at once. This never creates or changes a file.

## State in the frontend

| State | Meaning |
|---|---|
| Look | The mode and theme on screen. Starts with the saved one. |
| Number of the choice | Goes up with every choice, and is sent with it, so that the last one stays |
| Not saved | Which of the two choices differ from what was saved last. Known once no save is running. Empty when the latest one was saved. |

```text
                 mode toggle
standard dark  <-------------->  standard light
      ^                                ^
      | Sakura toggle                  | Sakura toggle
      v                                v
sakura dark    <-------------->  sakura light
                 mode toggle
```

Every switch happens at once, whether or not saving works.
