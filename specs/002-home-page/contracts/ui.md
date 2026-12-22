# Contract: User Interface

This replaces the "Layout" section of the [001 UI contract](../../001-log-income-expenses/contracts/ui.md)
and its statement that the app has one screen. Its other rules still apply to the Income/Expense page.
The change to the data behind it is in the [command contract](./tauri-commands.md).

## Layout

```text
Wide window (from 768 pixels)            Narrow window, bar open
+--------------------------------+       +------------------+
| [=] Pocket                     |       | [=] Pocket       |
+----------+---------------------+       +-----------+------+
| Income/  | Home                |       | Income/   |      |
| Expense  | Total Balance       |       | Expense   | page |
|          | Recently added      |       |           | (dim)|
+----------+---------------------+       +-----------+------+
| confirmation, when there is one|       | confirmation     |
+--------------------------------+       +------------------+
```

| Part | Behavior |
|---|---|
| Header | At the top of every page and never scrolls. The button comes first, then the Pocket name. |
| Navigation bar | 14rem (224 pixels) wide in all. Beside the page in wide windows, over it in narrow ones. |
| Page | The only part that scrolls. It opens at the top. |
| Income/Expense columns | Form beside balance and list when the page is at least 45rem (720 pixels) wide. Otherwise one column: balance, form, list. |

## Components

| Component | Behavior |
|---|---|
| `AppHeader` | Holds the button that hides and shows the bar, and the Pocket name, which opens the home page. |
| `NavigationBar` | Holds one page button, "Income/Expense". |
| `HomePage` | Heading "Home", the Total Balance, and "Recently added" with the last 10 entries added, last added first. No Edit, Delete, or Show more. |
| `IncomeExpensePage` | Heading "Income/Expense", then the existing balance, form, and list. |
| `EntriesSection` | A panel with a heading that shows loading, a failure with "Try again", or the list. Used by both pages. |
| `EntryList`, `EntryRow` | As now. "Edit" and "Delete" appear only on the Income/Expense page. |

## Text

| Where | Text |
|---|---|
| Home page without entries | Nothing here yet. Open Income/Expense to log your first entry. |
| Save failed while another page is open | Not saved. Open Income/Expense to see what went wrong. |
| Loading | Loading your entries… |

## Behavior

- The app opens on the home page.
- Choosing a page shows it from the top and moves focus to its main heading. Choosing the page that is
  already open changes nothing, except that it closes the bar in a narrow window.
- A half-filled new entry, including a half-filled date or time, is kept while another page is open.
- Confirmations stay for their full time when the page changes.
- While loading or after a failure, no balance is shown on either page.
- In a narrow window, the bar closes when the user presses its button or Escape, presses outside it, or
  chooses a page. The page behind it cannot be used while it is open.
- If focus is in the bar when it closes without a page change, focus moves to its button.
- While a dialog is open, the header and the bar cannot be used.

## Accessibility

| Element | What screen readers get |
|---|---|
| Bar | A navigation landmark named "Main" |
| Hide/show button | "Navigation bar", expanded or collapsed |
| Pocket name | "Pocket, home", and the current page when the home page is open |
| Income/Expense button | "Income/Expense", and the current page when it is open |
| Page | A main landmark whose level 1 heading is the page's name |

A hidden bar cannot be reached by keyboard or screen reader. Tab order is header, bar, page.

## Design rules

How each rule in [Designs/design.md](../../../Designs/design.md) is met. All of them are also reviewed by
eye against that file before the work is done.

| Rule | In this feature | Check |
|---|---|---|
| Usable at all window sizes | The bar covers the page only in narrow windows, and columns follow the page's width | `responsive.e2e.ts` at 360, 768, and 1000 pixels: both pages, bar shown and hidden |
| Values come from the shared theme | One new named width, `--container-columns`. No one-off values. | Review; the theme already removes Tailwind's own colors, type sizes, and corners |
| Reuse shared components | `Button`, `BalanceCard`, `EntryRow`, `EntryList`, `ErrorMessage`, and `StatusMessage` are used on both pages or extended | Review |
| Same element, same look | Entries, balance, loading, and errors come from the same components on both pages | Integration tests |
| One neutral theme | No new colors | `theme.test.ts` |
| Color only for meaning | Green income and red negative balances or errors, each with text or a sign as well | `theme.test.ts`; component tests for the text and signs |
| Main action and selected option are solid white with black text | "Income/Expense" is solid white when open. The hide/show button and the Pocket name are quieter. | Unit test for the current mark; review |
| One typeface | Inherited from the theme | Review |
| Shared glass styles | Wide bar: `glass`. Hide/show button: `glass-control`. Panels: `glass`. | Review |
| Glass over content blurs it | Narrow bar: `glass-floating` above `bg-backdrop`, the same layers as a dialog | `theme.test.ts`, whose dialog case is extended to name the bar |
| Contrast on the lightest background | The same layers as existing panels and dialogs | `theme.test.ts`; `accessibility.e2e.ts` on both pages, with the bar shown, hidden, and open over the page |
| Solid when transparency is reduced or blur is missing | Built into `glass-floating` | Review with the system setting on |
