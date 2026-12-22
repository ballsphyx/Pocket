# Data Model: Home Page

Nothing new is stored, so there is no migration. `Entry` and Total Balance are defined in the
[001 data model](../001-log-income-expenses/data-model.md). `Overview` gets one new field, described in
the [command contract](./contracts/tauri-commands.md).

## What the home page shows

| Part | Source | Rule |
|---|---|---|
| Total Balance | `overview.balanceCentavos` | Covers all entries, not only those listed (FR-002) |
| Recently added | `overview.recentlyAdded` | At most 10 entries, by `id` from highest to lowest (FR-003) |

`id` is never reused and never changes, so it gives the order in which entries were added:

| Action | Effect on "Recently added" |
|---|---|
| Log an entry, whatever its date | It comes first. With more than 10, the last one drops out. |
| Edit an entry | Its values change, but not its place |
| Delete a listed entry | The next most recently added one joins the end |

## Screen state

Kept in memory only, and lost when the app closes.

| State | Values | Starts as | Changes when |
|---|---|---|---|
| Current page | `home`, `incomeExpense` | `home` | The user chooses a page. Not possible while a dialog is open. |
| Bar expanded in wide windows | yes, no | yes | The user presses the button in a wide window |
| Bar open in narrow windows | yes, no | no | See below |

How many older entries are shown, the open dialog, and the notification belong to the whole app, as now.

### The navigation bar

"Wide" means a window of at least 768 pixels.

```text
Wide:    full bar <--button--> icon strip

Narrow:  no bar --button--> full bar over the page
         full bar --button, Escape, press outside, or choose any page--> no bar

Resizing across 768 pixels:
  to narrow --> no bar
  to wide   --> as the user last left it in a wide window
```

### Overview

`loading`, `failed`, or `ready`, as now. Both pages show the same state, so trying again on one updates
both.
