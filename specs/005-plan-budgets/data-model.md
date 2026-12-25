# Data Model: Plan Budgets

This adds to the data models of [003](../003-manage-accounts/data-model.md) and [004](../004-edit-account-balance/data-model.md). What is not
mentioned here stays the same.

## Budget

SQLite table `budgets`.

| Column | Meaning | Rule |
|---|---|---|
| `id` | Gives the order in which budgets were added. Never used again. | Set by the database |
| `name` | As shown | 1 to 50 characters. Not unique. |
| `start_date` | First day, `YYYY-MM-DD` | January 1, 1900 or later |
| `end_date` | Last day, `YYYY-MM-DD` | Not before `start_date`, and December 31, 9999 or earlier |
| `expected_income_centavos` | What the budget has to spend | 1 to 99,999,999,999 |

## Planned expense

SQLite table `planned_expenses`. Its key is the budget and the category together.

| Column | Meaning | Rule |
|---|---|---|
| `budget_id` | The budget it belongs to | Must exist. Deleting the budget deletes its planned expenses. |
| `category` | The key of an expense category from 001 | At most once per budget |
| `amount_centavos` | What the user plans to spend | 1 to 99,999,999,999 |

Every budget has one to nine of them, or since [006](../006-track-loans/data-model.md#planned-expense), at least one of them or of those for loans. `CHECK` constraints cover the dates and amounts as a second line of defence.

## Calculated from both and the entries

Nothing here is stored. "Its entries" are those whose `occurred_at` is on a day from `start_date` to `end_date`, both included, from any
account.

```text
planned         = sum of its planned expenses
received        = its income entries
spent           = its expense entries, of every category
remaining       = expected income - spent              negative: over by that much
for each planned expense:
  spent         = its expense entries of that category
  left          = planned - spent                      negative: over by that much
not planned     = spent - spent of all planned categories
days            = end date - start date + 1
days left       = end date - today + 1                 only while it is current
```

Zero left or remaining is not over. Transfers and balance adjustments never count. Since [006](../006-track-loans/data-model.md), payments of
loans that the user owes count as spent, for the loan or as not planned.

| Status | When |
|---|---|
| `current` | `start_date` <= today <= `end_date` |
| `upcoming` | today < `start_date` |
| `ended` | `end_date` < today |

**Order of budgets**: current, then upcoming, then ended. Current ones by the earliest end and then the latest start, upcoming ones by the earliest
start, and ended ones by the latest end. What is still the same: last added first.

**Categories on the home page** (`mostUsedCategories`): up to four, by the largest `spent / planned`, then the larger plan, then the order of 001.

## Presets and the range of a copy

| Preset | Range |
|---|---|
| `week` | 7 days from today |
| `halfMonth` | 15 days from today |
| `month` | From today to the day before the same day of the next month, or before its last day if it does not have that day |
| `year` | The same, with the next year |

A preset that would end after December 31, 9999 is left out.

A copy starts on the day after the original ends. If the original is exactly the 1st to the 15th or the 16th to the last day of a month, the
copy is the next such half. If it is exactly a month or year from any day on, the copy is the next one. Otherwise it has as many days as the original. It has no dates if it would end after December 31, 9999.

## Existing data

Migration step 4 creates both tables, in one transaction, the first time that the new version opens the database. It touches no existing table.
Failure and older versions behave as in 003.

## Validation

Every rule is checked in Rust, and every invalid field is reported at once.

| Field | Rule | Spec |
|---|---|---|
| Name | Spaces and line breaks as for accounts, then 1 to 50 characters | FR-007 |
| Start and end date | Both given, real, and from January 1, 1900 to December 31, 9999 | FR-006 |
| End date | Not before the start date. Only checked when both are valid. | FR-006 |
| Expected income | As the amount of an entry | FR-008 |
| Planned expenses | At least one | FR-009 |
| Category of each | One of the expense categories, and not in an earlier row | FR-009 |
| Amount of each | As the amount of an entry | FR-009 |

Planning more than the expected income is not an error (FR-010).

## Lifecycle

```text
form --save--> saved --edit, save--> saved --delete (confirmed)--> removed permanently
                 |
                 +--copy--> form of a new budget --save--> a second saved budget
```

Saving an edited budget replaces its values and all of its planned expenses in one transaction. No change to a budget touches `entries` or
`accounts`.

## Screen state

Kept in memory only.

| State | Change |
|---|---|
| Overview | Also the budgets, the presets, and the day it was made for |
| Budget page | Which budgets show their categories. At first, only the first in the list. A budget that is added or copied joins them. |
| Budget form | The presets as they were when it opened, which of them or a custom range is chosen, the text of every field, the rows of planned expenses, and the latest preview |
