# Contract: Tauri Commands

This changes the commands of [001](../../001-log-income-expenses/contracts/tauri-commands.md) and
[002](../../002-home-page/contracts/tauri-commands.md). Everything else there still applies, including the
guarantees.

## Types

```ts
type EntryType = "income" | "expense" | "transfer";   // changed

interface EntryInput {
  entryType: EntryType;
  amount: string;
  category: string | null;     // ignored for a transfer
  accountId: number | null;    // new: for a transfer, the account it comes from
  toAccountId: number | null;  // new: only for a transfer, otherwise ignored
  note: string;
  date: string;
  time: string;
}

interface IncomeOrExpense {
  id: number;
  entryType: "income" | "expense";
  amountCentavos: number;
  category: string;
  accountId: number;           // new
  toAccountId: null;           // new
  note: string | null;
  occurredAt: string;
}

interface Transfer {           // new
  id: number;
  entryType: "transfer";
  amountCentavos: number;
  category: null;
  accountId: number;           // the account it comes from
  toAccountId: number;
  note: string | null;
  occurredAt: string;
}

type Entry = IncomeOrExpense | Transfer;              // changed

type AccountType = "cash" | "eWallet" | "bank";       // new

interface AccountInput {       // new
  name: string;
  accountType: AccountType | null;
}

interface Account {            // new
  id: number;
  name: string;
  accountType: AccountType;
  balanceCentavos: number;
  inUseMessage: string | null; // why it cannot be deleted, or null if it can
  emptyMessage: string | null; // why no expense or transfer can take money from it, or null if one can
}

interface Overview {
  accounts: Account[];         // new: in the order in which they were added
  entries: Entry[];            // now also transfers
  hasMore: boolean;
  recentlyAdded: Entry[];      // now also transfers
  balanceCentavos: number;     // the sum of the balances of `accounts`
}

type Field =
  | "amount" | "category" | "note" | "dateTime"
  | "entryType" | "account" | "toAccount"             // new, for entries
  | "balance"                                         // new: the amount, when the account has less
  | "name" | "accountType";                           // new, for accounts

type CommandError =
  | { kind: "validation"; fields: { field: Field; message: string }[] }
  | { kind: "notFound"; message: string }
  | { kind: "inUse"; message: string }                // new
  | { kind: "storage"; message: string };
```

## Commands

| Command | Arguments | Returns | Errors |
|---|---|---|---|
| `create_account` (new) | `{ input: AccountInput }` | `Account` | `validation`, `storage` |
| `update_account` (new) | `{ id: number, input: AccountInput }`. Since [004](../../004-edit-account-balance/contracts/tauri-commands.md), `input` also has the balance. | `Account` | `validation`, `notFound`, `storage` |
| `delete_account` (new) | `{ id: number }` | `null` | `inUse`, `notFound`, `storage` |
| `create_entry`, `update_entry`, `delete_entry` | As before, also for transfers | As before | As before |
| `list_categories`, `get_overview` | As before | As before. Since [005](../../005-plan-budgets/contracts/tauri-commands.md), `Overview` also has the budgets, the presets, and today's date. | As before |

## Messages

| Field or error | Message |
|---|---|
| `name`, missing | Enter a name. |
| `name`, too long | Shorten the name to 50 characters or fewer. |
| `name`, taken | You already have an account named GCash. Choose another name. |
| `accountType` | Choose a type. |
| `account`, income or expense | Choose an account. |
| `account`, transfer | Choose the account the money comes from. |
| `account`, expense or transfer, with ₱0.00 or less | This account is empty. Choose another one, or log income to it first. |
| `account`, saved income that becomes an expense, or a transfer turned around, with nothing left without it | Without this entry, this account is empty. Choose another one. |
| `balance` | This is more than the account has. Enter ₱10.00 or less, or choose another account. |
| `toAccount`, missing | Choose the account the money goes to. |
| `toAccount`, same as the other | Choose a different account from the one the money comes from. |
| `entryType` | A transfer cannot be changed into income or an expense, or the other way round. |
| `inUse` | GCash is used by 3 entries and 1 transfer. Move them to another account or delete them first. |
| `notFound`, account | This account no longer exists. |
| `notFound`, entry or transfer | This no longer exists. |
| `storage`, when reading or changing fails | Your saved data could not be read or changed. Please try again. |

The `inUse` message leaves out a count of 0, and says "1 entry" or "1 transfer" for one. Since
[004](../../004-edit-account-balance/contracts/tauri-commands.md#messages), it also counts balance adjustments. An
account named "GCash" is an example. The taken name is shown as it was saved.

The last two replace today's texts, which say "entry" and "entries". Once a row is gone, Rust cannot know whether it was an
entry or a transfer, and `storage` can now also be about an account.

## Guarantees

- `accounts`, both lists, and `balanceCentavos` are read from the same point in time.
- `balanceCentavos` always equals the sum of the balances of `accounts`.
- `hasMore`, `limit`, and the 10 in `recentlyAdded` count entries and transfers together.
- No entry can be saved without an account that exists, whatever the caller sends.
- No expense or transfer can take more than its account has, whatever the caller sends. This is checked in the same
  transaction that saves it, so two windows cannot spend the same money. `emptyMessage` only lets the form say so
  earlier. For an edit, see the [data model](../data-model.md#validation).
- `delete_account` never deletes an account that an entry or transfer uses. It checks this itself, and does not
  rely on an `inUseMessage` that was read earlier.
- Opening a database from before this feature gives all its entries to the account "Cash", once.
