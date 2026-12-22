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
| Current page | `home`, `incomeExpense` | `home` | The user chooses a page |
| Bar shown in wide windows | yes, no | yes | The user presses the button in a wide window |
| Bar open in narrow windows | yes, no | no | See below |
| Failed save to report | a message, none | none | Set when a save fails while another page is open. Cleared when Income/Expense opens or another save starts. |

### The navigation bar

"Wide" means a window of at least 768 pixels.

```text
Wide:    shown  <--button-->  hidden

Narrow:  hidden --button--> open over the page
         open   --button, Escape, press outside, or choose a page--> hidden

Resizing across 768 pixels:
  to narrow --> hidden
  to wide   --> as the user last left it in a wide window
```

### Overview

`loading`, `failed`, or `ready`, as now. Both pages show the same state, so a failure on one is also
shown on the other.
