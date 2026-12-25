# Contract: User Interface

> **Changed by [Accounts and Transfers](../../003-manage-accounts/contracts/ui.md) (003):** the bar has a
> second page button, "Accounts", and the home page also shows account cards or "Go to Accounts". `EntriesSection`
> is now `OverviewSection`. What is said here about both pages holds for all three.

> **Changed by [Plan Budgets](../../005-plan-budgets/contracts/ui.md) (005):** the bar also has "Budget", and the home
> page shows the current budget, in wide windows beside "Recently added". In that narrow column, the parts of an entry are
> arranged differently.

> **Changed by [Sakura Mode](../../007-sakura-mode/contracts/ui.md) (007):** the bar has the toggle "Sakura Mode" at its
> bottom, in every form. In the Sakura theme, what is solid white here is solid pink.

This adds the navigation bar and the home page to the
[001 UI contract](../../001-log-income-expenses/contracts/ui.md). Its rules for the list, the form, and
the dialogs still apply to the Income/Expense page. The change to the data behind the home page is in the
[command contract](./tauri-commands.md).

## Layout

```text
Wide window, full bar                 Wide window, icon strip          Narrow window, bar open
+-------------+-------------------+   +-----+---------------------+    +------------------+
| Pocket  [=] | Total Balance     |   | (P) | Total Balance       |    | Pocket       [=] |
|             |                   |   | [=] |                     |    |                  |
| (i) Income/ | Recently added    |   |     | Recently added      |    | (i) Income/      |
|     Expense |                   |   | (i) |                     |    |     Expense      |
|             |                   |   |     |                     |    |                  |
+-------------+-------------------+   +-----+---------------------+    +------------------+
```

| Part | Behavior |
|---|---|
| Top of the bar | The Pocket name, then the button that collapses the bar. The full bar has the name on the left and the button on the right. The strip has the symbol of the name above the button. In a narrow window, the name is in the upper left corner and the button in the upper right one, also while the bar is hidden. |
| Navigation bar | As high as the window. 14rem (224 pixels) wide as the full bar, and 4rem (64 pixels) as the strip. Beside the page in wide windows (from 768 pixels). In narrow ones, it covers the whole window and is solid. |
| Page | Fills the rest of the window, however large it is, with a margin of 1rem (16 pixels) around its panels. |
| Window | At least 360 pixels wide and 480 pixels high. |
| Home page | The Total Balance, then "Recently added", which reaches the bottom of the page. Since [006](../../006-track-loans/contracts/ui.md), each part scrolls on its own, and the page only when the window is too small. |
| Income/Expense page | As now: the list fills the page, and only the entries scroll. |
| Notification | In the middle of the top of the window, over everything except dialogs. It never covers the bar beside the page, or the Pocket name and the button above it. |

## Components

| Component | Behavior |
|---|---|
| `NavigationBar` | Holds the Pocket name, which opens the home page, the button that collapses and expands the bar, and one page button, "Income/Expense", with its icon. |
| `Tooltip` | Shows a short text beside a control that is pointed at or has keyboard focus. Escape closes it. |
| `HomePage` | The Total Balance, and "Recently added" with the last 10 entries added, last added first, with "See all" beside its heading. No Log, Edit, Delete, or Show more. |
| `IncomeExpensePage` | The existing list, Log button, and dialogs. |
| `EntriesSection` | A panel with a heading that shows loading, a failure with "Try again", or the list. Used by both pages. |
| `EntryList`, `EntryRow` | As now. "Edit" and "Delete" appear only on the Income/Expense page. On the home page, notes are shortened to 2 lines ending with "…". |

## Text

| Where | Text |
|---|---|
| Home page without entries | Nothing here yet. Open Income/Expense to log your first entry. |
| Its button | Go to Income/Expense |
| Home page with entries, button beside "Recently added" | See all |
| Button tooltip | "Collapse navigation bar" or "Expand navigation bar" |
| Pocket name tooltip | Go to home page |
| Strip icon tooltip | Income/Expense |
| Loading, on both pages | Loading your entries… |

## Behavior

- "See all" and "Go to Income/Expense" open the Income/Expense page. Neither is shown while loading or after a failure.
- The app opens on the home page, with the full bar in a wide window and no bar in a narrow one.
- Choosing a page shows it from the top and moves focus to the start of the page area. Choosing the page
  that is already open changes nothing, except that it closes the bar in a narrow window.
- Older entries that were revealed with "Show more" stay revealed when the user leaves the
  Income/Expense page and returns. The list starts at the top.
- While a dialog is open, the bar cannot be used.
- Notifications stay for their full time when the page changes.
- While loading or after a failure, no balance is shown.
- In a narrow window, the bar closes when the user presses its button or Escape, or chooses any page.
  Pressing an empty part of it does nothing. One Escape closes the bar and any open tooltip. The page behind it cannot be used while it is open.
- If focus is in the bar when it disappears without a page change, focus moves to its button.
- The bar moves for about 0.2 seconds, or changes instantly when the system asks for less motion. It stays
  smooth when it is toggled again and again: the page slides with it, and gets its new width only once.

## Accessibility

| Element | What screen readers get |
|---|---|
| Bar | A navigation landmark named "Main" |
| Collapse button | "Navigation bar", expanded or collapsed |
| Pocket name | "Pocket, go to home page", and the current page when the home page is open |
| Income/Expense button | "Income/Expense", in the full bar and in the strip, and the current page when it is open |
| "See all" | "See all entries" |
| Page | A main landmark named "Home" or "Income/Expense" by a level 1 heading that is not visible |

A bar that is not shown cannot be reached by keyboard or screen reader. Tab order is the Pocket name,
the bar's button, "Income/Expense", and the page.

## Design rules

How each rule in [Designs/design.md](../../../Designs/design.md) is met. All of them are also reviewed by
eye against that file before the work is done.

| Rule | In this feature | Check |
|---|---|---|
| Usable at all window sizes | The bar covers the page only in narrow windows, and then all of it | `responsive.e2e.ts` at 360, 768, and 1000 pixels wide, and at 360 by 480: both pages, with every form of the bar |
| Values come from the shared theme | Widths come from the theme's spacing. No one-off values. | Review; the theme already removes Tailwind's own colors, type sizes, and corners |
| Reuse shared components | `Button`, `BalanceCard`, `EntryRow`, `EntryList`, and `ErrorMessage` are reused or extended. `Tooltip` is new because nothing like it exists. | Review |
| Same element, same look | Entries, loading, and errors come from the same components on both pages. **Exception**: notes are shortened on the home page ([reason](../plan.md#complexity-tracking)). | Integration tests |
| Most important content is most prominent | The Total Balance comes first on the home page and has the largest text. "Recently added" follows. | End-to-end check that the balance is first and has the largest text |
| Content stands out more than components | The bar, the collapse button, and the Pocket name are quiet. Only the open page's button is solid white. | End-to-end check that nothing else in the bar is solid white |
| Clear text levels | **Exception**: no visible page headings, by the user's choice ([reason](../plan.md#complexity-tracking)). Section headings, main text, and secondary text keep their current looks. "Total Balance" is a label, not a heading. | End-to-end checks of heading levels, of section headings being larger than main text, and of secondary text being smaller or dimmer |
| At most one main action in each group | "Log" on the Income/Expense page, as now. The home page has none. | Review |
| Related items are grouped | The balance and the list each have their own panel. The page button is inside the bar. | Review |
| One neutral theme | No new colors | `theme.test.ts` |
| Color only for meaning | Green income and red negative balances or errors, each with text or a sign as well | `theme.test.ts`; component tests for the text and signs |
| Main action and selected option are solid white with black text | "Income/Expense" is solid white when open, with a black icon | Unit test; review |
| One typeface | Inherited from the theme | Review |
| Shared glass styles | Panels: `glass`. Bar beside the page: `glass-side`, which is darker, so that the page stands out. Collapse button: `glass-control`. | Review |
| Glass over content blurs it | Tooltips: `glass-notification`. The narrow bar, `glass-side-cover`, is solid, so nothing is seen through it. | `theme.test.ts` |
| Contrast on the lightest background | The bar beside the page has its own check. The rest has the same layers as existing panels, dialogs, and notifications. | `theme.test.ts`; `accessibility.e2e.ts` on both pages, with every form of the bar |
| Solid when transparency is reduced or blur is missing | Built into the tooltips. The narrow bar is always solid. | Review with the system setting on |
| Notifications | Below the Pocket name in narrow windows, and at the top between margins wider than the bar in wide ones. They stay when the page changes. | End-to-end check that the navigation stays uncovered; integration test for the time |
