# Contract: Tauri Commands

This changes the commands of [003](../../003-manage-accounts/contracts/tauri-commands.md). Everything else there still
applies, including the guarantees.

## Types

```ts
type EntryType = "income" | "expense" | "transfer" | "adjustment";   // changed

interface EntryInput {
  entryType: "income" | "expense" | "transfer";   // an adjustment is refused
  // the rest is unchanged
}

interface BalanceAdjustment {      // new
  id: number;
  entryType: "adjustment";
  amountCentavos: number;          // the difference: never 0, and negative when the balance went down
  category: null;
  accountId: number;
  toAccountId: null;
  note: null;
  occurredAt: string;              // when it was saved
}

type Entry = IncomeOrExpense | Transfer | BalanceAdjustment;         // changed

interface AccountEdit extends AccountInput {                         // new
  balance: string;                 // as shown in the form, without ₱, such as "2,000.50"
  shownBalanceCentavos: number;    // the balance that the form opened with
}

type Field = /* as before */ | "accountBalance";                     // new: the balance of an edited account
```

`amountCentavos` of all other types stays above zero.

## Commands

| Command | Arguments | Returns | Errors |
|---|---|---|---|
| `update_account` (changed) | `{ id: number, input: AccountEdit }` | `Account`, with its new balance | `validation`, `notFound`, `storage` |
| `create_account` | As before, without a balance | As before | As before |
| `delete_entry` | As before, also for a balance adjustment | As before | As before |
| `create_entry`, `update_entry` | As before, not for a balance adjustment | As before | As before |
| `get_overview` | As before | Both lists can contain balance adjustments | As before |

## Messages

| Field or error | Message |
|---|---|
| `accountBalance`, missing | Enter a balance. |
| `accountBalance`, negative | The balance cannot be negative. Enter ₱0.00 or more. |
| `accountBalance`, not an amount | Enter a balance with only digits and up to two decimal places, such as 1,250.50. |
| `accountBalance`, too large | Enter a balance of ₱999,999,999.99 or less. |
| `entryType`, making or editing an adjustment as an entry | A balance adjustment can only be made by editing an account, and cannot be changed. |
| `inUse`, no balance adjustments | As before |
| `inUse`, only balance adjustments | GCash is used by 2 balance adjustments. Delete them first. |
| `inUse`, balance adjustments and others | GCash is used by 3 entries, 1 transfer, and 2 balance adjustments. Delete the balance adjustments, and move or delete the rest first. |

As before, a count of 0 is left out, and 1 has the singular. With one adjustment only, the advice is "Delete it first." With
two kinds, they are joined by "and" without a comma.

## Guarantees

- A changed balance is recorded in the same transaction as the name and type. Either all are saved or none.
- After `update_account` with a changed balance, the account has exactly that balance, whatever other windows did before.
- When `balance` is the same amount as `shownBalanceCentavos`, the saved balance is not touched, and no rule for balances
  applies.
- At most one balance adjustment is added by each call, and never one of zero.
- No command can save a changed balance below zero, whatever the caller sends.
- `accounts`, both lists, and `balanceCentavos` still come from the same point in time, and `balanceCentavos` still equals
  the sum of all accounts. `hasMore`, `limit`, and the 10 in `recentlyAdded` count balance adjustments too.
- Opening a database from before this feature changes no entry, transfer, account, or balance.
