# Contract: User Interface

This adds to the UI contracts of [002](../../002-home-page/contracts/ui.md), [003](../../003-manage-accounts/contracts/ui.md), and
[004](../../004-edit-account-balance/contracts/ui.md). What is not mentioned here stays the same.

Since [006](../../006-track-loans/contracts/ui.md), "Loans" is the last page button, and planned expenses can also be for loans, which the form
fills in when they are due. The home page also has an overview of loans below that of the budget.

## Layout

```text
Home page, page area from 720 pixels
+------------------------------+  +------------------------------+
| Total Balance                |  | account cards                |
+------------------------------+  +------------------------------+
+--- 70% -----------------------------------+  +--- 30% ---------+
| Budget                          [See all] |  | Recently        |
|                                           |  | added [See all] |
|-------------------------------------------|  |-----------------|
| December                                  |  | [↗] Food        |
| Dec 1 – Dec 31, 2026 · 31 days            |  |     Expense     |
| · 8 days left                             |  |     ₱120.00     |
| Remaining                                 |  |     Wallet ·    |
| ₱7,000.00                                 |  |     Dec 24, ... |
| [==============--------]                  |  |-----------------|
| ₱13,000.00 of ₱20,000.00 spent            |  | ...             |
| ₱500.00 of this was not planned           |  |                 |
| ₱15,000.00 of ₱20,000.00 received         |  |                 |
| Food                      ₱1,500.00 left  |  |                 |
| [================------]                  |  |                 |
| ₱4,500.00 of ₱6,000.00 spent              |  |                 |
+-------------------------------------------+  +-----------------+

Budget page                                     Budget form
+-------------------------------------------+   +---------------------------------+
| Budgets                     [Add budget]  |   | Name (required)                 |
|-------------------------------------------|   | [ December                    ] |
| [▤] December                     Current  |   | Date range (required)           |
|     Dec 1 – Dec 31, 2026 · 31 days ...    |   | [ Custom range              v ] |
|     Remaining, bar, spent, received       |   | Start date      End date        |
|     Show categories      [✎] [⧉] [🗑]     |   | (required)      (required)      |
|                                           |   | [ 12/01/2026 ]  [ 12/31/2026 ]  |
|-------------------------------------------|   | 31 days                         |
| [▤] January                     Upcoming  |   | Expected income (required)      |
|     ...                                   |   | [ ₱ 20,000.00                 ] |
+-------------------------------------------+   | Planned expenses (required)     |
                                                | [ Food      v ][ ₱ 6,000.00 ][x]|
                                                | [ Transport v ][ ₱ 2,000.00 ][x]|
                                                | [ Add category                ] |
                                                | Planned: ₱8,000.00              |
                                                | ₱12,000.00 left to plan         |
                                                | [         Save budget         ] |
                                                | [            Cancel           ] |
                                                +---------------------------------+
```

With a preset, the form has no date fields, and the line below the dropdown is "Dec 24, 2026 – Jan 23, 2027 · 31 days".

In a page area below 720 pixels, the budget overview is above "Recently added", and both have the full width. In a narrow form, the amount of a
planned expense is below its category.

## Components

| Component | Behavior |
|---|---|
| `BudgetPage`, `BudgetRow` | Every budget, in the order given, with its actions. Categories can be shown and hidden for each. |
| `BudgetOverview` | The first budget if it is current, with the up to four categories that have the largest share of their plan spent |
| `BudgetTotals`, `CategoryProgress` | The same on both pages |
| `BudgetForm`, `PlannedExpenseFields` | For a new, copied, or saved budget |
| `DeleteBudgetDialog` | Uses the shared `DeleteDialog` |
| `DateField` | New shared component, moved out of `DateTimeField` |
| `UsageBar` | New shared component |
| `SelectField` | Also without a placeholder, when something is always chosen |
| `RowActions` | Also "Copy", between "Edit" and "Delete" |
| `ListRow`, `EntryRow` | Arrange themselves by the width of their list |
| `HomePage` | The new row, once everything is loaded |

## Text

| Where | Text |
|---|---|
| Navigation bar | Budget |
| Dates | "Dec 1 – Dec 31, 2026", or with both years when they differ, "Dec 24, 2026 – Jan 5, 2027". One day: "Dec 24, 2026". |
| Number of days | "31 days", "1 day" |
| Days left | "8 days left", "Last day" |
| Status | "Current", "Upcoming", "Ended" |
| Remaining | "Remaining" and ₱7,000.00, or "Over by ₱50.00". Exactly spent: ₱0.00. |
| Spent and received | "₱13,000.00 of ₱20,000.00 spent" and "₱15,000.00 of ₱20,000.00 received" |
| Not planned | "₱500.00 of this was not planned". Left out when it is zero. |
| Total planned | "Planned: ₱8,000.00", above the categories on the Budget page only |
| A category | "₱1,500.00 left" or "Over by ₱200.00", or "₱0.00 left" when exactly the plan is spent, and "₱4,500.00 of ₱6,000.00 spent" |
| Categories button | "Show categories" or "Hide categories" |
| Budget page, loading | Loading your budgets… |
| Budget page, none | You have no budgets yet. Add one to plan what you want to spend. |
| Home page, no current budget, whether or not there are others | You have no budget for today. Add one on the Budget page. |
| Its button | Go to Budget |
| Form titles | "New budget", also for a copy, and "Edit budget" |
| Form, date range | "1 week", "Half a month", "1 month", "1 year", "Custom range" |
| Form, below the date range | "Dec 24, 2026 – Jan 23, 2027 · 31 days", or for a custom range, "31 days" |
| Form, expected income | Hint: What you can spend in this budget. It does not change your balances. |
| Form, below the rows | "Planned: ₱8,000.00", then "₱12,000.00 left to plan", "Everything is planned", or "₱1,000.00 more than your expected income" |
| Form, buttons | "Add category", "Remove", "Save budget" or "Save changes", "Cancel" |
| Discard question | "The new budget will not be saved." or "The budget will stay as it was before you opened it." |
| Delete question | Delete this budget? Then its name and dates, "Your entries and balances will not change.", and "This cannot be undone." |
| Its buttons | "Keep budget" and "Delete budget" |
| Notifications | "Successfully added", "Successfully updated", or "Successfully deleted", and the budget's name |

Invalid fields have the messages from the [command contract](./tauri-commands.md#messages).

## Behavior

- "Add budget" is shown once the budgets are loaded, and not while they are loading or after a failure, like "Log" on Income/Expense. Only the
  list scrolls, so the button stays in reach.
- "Budget" is the last page button in the navigation bar. "See all" and "Go to Budget" open the same page.
- A new form starts with "1 month", one empty planned expense, and focus on the name. A copy starts with the values of the original and the next
  range. An edited budget starts with its own values. Both start with the preset that has exactly their dates, or else with "Custom range".
- Choosing a preset hides the date fields and shows its dates as text. Choosing "Custom range" shows the fields with the dates that were chosen
  before. It stays chosen, whatever dates are filled in. Focus stays on the dropdown.
- The number of days appears only for valid dates in the right order. It and the totals follow every change.
- "Add category" adds a row and moves focus to its category. "Remove" moves focus to the category of the row before it, or of the new first row.
  Adding or removing a row clears the messages in the rows, because they would be beside the wrong one.
- A message goes away when the user changes its field. Choosing a preset removes those of both dates. Changing either date also removes "The end date cannot be before the start date."
- Closing asks first only when a value differs from what the form started with.
- When the Budget page opens, only the first budget shows its categories. A budget that was just added or copied shows them too. What is
  shown otherwise stays when the list is updated, until the page is left.
- After saving, focus returns to the button that opened the form. After deleting, it goes to the list.
- Until everything is loaded, or when that fails, the home page has only "Recently added" at full width, with the message.
- Opening a page or the budget form on a new day reads everything again first. If that fails, the form does not open, and the page shows the
  usual message with "Try again". A form that is already open at midnight keeps its dates and
  presets until it is closed.
- A planned amount that is missing or not valid yet is left out of the total in the form. Without a valid expected income, only the total
  is shown.
- Beside each other, the budget and "Recently added" are equally high. *(Changed by [006](../../006-track-loans/contracts/ui.md): "Recently added" is as high as the budget and the loans together, and each part scrolls on its own.)*
- Nothing on the home page changes a budget.

## Accessibility

| Element | What screen readers get |
|---|---|
| Budget overview | A region named "Budget" with a heading |
| List of budgets | A list. Each budget's name is a heading below the page's section heading. |
| Categories button | Its text and the budget's name, and whether the categories are shown |
| "See all" | "See all budgets" |
| Actions of a row | "Edit", "Copy", or "Delete", then the budget's name and dates |
| Bars | Nothing. The amounts beside them say the same. |
| Date range | A required list of options named "Date range". Both dates of a custom range are required too. |
| Dates of a preset and number of days in the form | Announced when it changes, because it appears away from the focus |
| A planned expense | A group named "Planned expense 1" and so on. "Remove" also says the category, or without one, the group, such as "Remove planned expense 2". |
| Totals in the form | The description of the group "Planned expenses". Not announced while typing. |

## Design rules

How this feature meets the rules in [Designs/design.md](../../../Designs/design.md) where it adds something.

| Rule | In this feature | Check |
|---|---|---|
| Usable at all window sizes | Two columns only from 720 pixels. Rows, the form, and totals wrap. | `responsive.e2e.ts` at the existing sizes and at both sides of 720 pixels, with the longest name, the largest amounts, and 9 categories |
| Shared theme and components | The new width is in the theme. Two new shared components, for a date and a bar. | Review and `theme.test.ts` |
| Most important content is most prominent | "Remaining" is the largest text of a budget, and smaller than the Total Balance | End-to-end check of text sizes |
| At most one main action in each group | "Save budget" in the form and "Add budget" on the page. "See all", "Go to Budget", and "Go to Income/Expense" are not solid white, because "Go to Accounts" can be on the same page. | Integration tests |
| Color only for meaning | Red only for "Over by …" and its bar, together with the words. Received income is an amount of the budget and stays neutral (FR-019). | Component tests |
| Glass and contrast | Panels keep `glass`. Bars meet 3:1 against their track. | Contrast in `theme.test.ts` |
| Icon buttons | "Copy" is two overlapping sheets, like "Edit" and "Delete" without a border and with a tooltip. "Remove" in the form keeps the normal glass style and has a tooltip. | Component tests |
| Notifications | Same component, place, and time, with the budget's name in the normal text color | Integration tests |
