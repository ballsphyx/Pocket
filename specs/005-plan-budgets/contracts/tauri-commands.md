# Contract: Tauri Commands

This adds to the commands of [003](../../003-manage-accounts/contracts/tauri-commands.md) and
[004](../../004-edit-account-balance/contracts/tauri-commands.md). Everything else there still applies, including the guarantees.

[006](../../006-track-loans/contracts/tauri-commands.md) adds loans to budgets: categories can also be `loan-` and an ID, budgets and planned
expenses have more fields, and deleting a loan changes how budgets name it.

## Types

All dates are `YYYY-MM-DD`.

```ts
interface DateRange { startDate: string; endDate: string }

interface BudgetInput extends DateRange {   // as shown in the form
  name: string;
  expectedIncome: string;                   // without ₱, such as "20,000.00"
  plannedExpenses: {
    category: string | null;                // a key of an expense category, or null for none
    amount: string;
  }[];
}

interface PlannedExpense {
  category: string;
  plannedCentavos: number;
  spentCentavos: number;
  leftCentavos: number;                     // negative when more is spent than planned, and 0 when exactly the plan is
}

interface Budget extends DateRange {
  id: number;
  name: string;
  dayCount: number;
  status: "current" | "upcoming" | "ended";
  daysLeft: number | null;                  // counts today; null unless it is current
  expectedIncomeCentavos: number;
  plannedCentavos: number;                  // the sum of the planned expenses
  receivedCentavos: number;
  spentCentavos: number;                    // of every category
  notPlannedCentavos: number;               // the part of it whose category is not in the budget
  remainingCentavos: number;                // negative when more is spent than expected as income
  plannedExpenses: PlannedExpense[];        // in the order of the categories
  mostUsedCategories: string[];             // up to 4, the largest share of the plan spent first
  nextRange: DateRange | null;              // for a copy; null after December 31, 9999
}

interface BudgetPreset extends DateRange {
  key: "week" | "halfMonth" | "month" | "year";
}

interface BudgetPreview {
  dayCount: number | null;                  // null unless both dates are valid and in order
  plannedCentavos: number;                  // of the amounts that are valid
  leftToPlanCentavos: number | null;        // negative when planned above it; null without a valid expected income
}

interface Overview {                        // changed: these are new
  today: string;                            // the day for which everything was calculated
  budgets: Budget[];                        // in the order of the data model
  budgetPresets: BudgetPreset[];            // in the order above; without those that end after 9999
}

interface FieldError {
  field: Field;
  index?: number;                           // new: the row of a planned expense, from 0
  message: string;
}

type Field = /* as before */
  | "startDate" | "endDate" | "expectedIncome"
  | "plannedExpenses"                       // the list as a whole
  | "plannedCategory" | "plannedAmount";    // these two always have an index
```

The name of a budget uses the existing field `name`.

## Commands

| Command | Arguments | Returns | Errors |
|---|---|---|---|
| `create_budget` (new) | `{ input: BudgetInput }` | `Budget` | `validation`, `storage` |
| `update_budget` (new) | `{ id: number, input: BudgetInput }` | `Budget` | `validation`, `notFound`, `storage` |
| `delete_budget` (new) | `{ id: number }` | `null` | `notFound`, `storage` |
| `preview_budget` (new) | `{ input: BudgetInput }` | `BudgetPreview` | None |
| `get_overview` (changed) | As before | Also has the new fields above | As before |

A copy is saved with `create_budget`.

## Messages

| Field or error | Message |
|---|---|
| `name`, `expectedIncome`, `plannedAmount` | As for the name of an account and the amount of an entry |
| `startDate`, missing or not real | Enter a start date that exists. |
| `endDate`, missing or not real | Enter an end date that exists. |
| `startDate` or `endDate`, too early or late | Enter a date from January 1, 1900 to December 31, 9999. |
| `endDate`, before the start | The end date cannot be before the start date. |
| `plannedExpenses`, none | Plan at least one expense. |
| `plannedCategory`, none or unknown | Choose a category. |
| `plannedCategory`, twice | This category is already in the budget. Choose another one. |
| `notFound` | This budget no longer exists. |

The form cannot send an empty list or the same category twice, so those two messages only guard against bugs.

## Guarantees

- Creating or updating saves the budget and all of its planned expenses in one transaction, or nothing.
- No budget command changes an entry, account, or balance, and no other command changes a budget.
- Budgets, accounts, and lists in one overview come from the same point in time, and all budgets use the same `today`.
- `spentCentavos` is always the sum of `spentCentavos` of the planned expenses and `notPlannedCentavos`. `remainingCentavos` is always
  `expectedIncomeCentavos - spentCentavos`, and `plannedCentavos` has no effect on it.
- `preview_budget` never opens the database and never fails because of what the user typed.
- Whatever `preview_budget` says about valid values is the same after saving them.
- Opening a database from before this feature changes no entry, transfer, account, or balance, and gives an empty list of budgets.
- Names and amounts of budgets are never written to a log.
