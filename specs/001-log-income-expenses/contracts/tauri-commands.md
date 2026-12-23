# Contract: Tauri Commands

> **Changed by [Accounts and Transfers](../../003-manage-accounts/contracts/tauri-commands.md) (003):** there are
> three more commands, for accounts. `EntryType`, `EntryInput`, `Entry`, `Overview`, `Field`, and `CommandError`
> have more values or fields, and some messages are different.

The frontend reaches application logic only through these five commands. JSON uses camelCase.

## Types

```ts
type EntryType = "income" | "expense";

interface EntryInput {
  entryType: EntryType;
  amount: string;          // as shown, without ₱, e.g. "2,000.50"
  category: string | null; // category key
  note: string;            // "" for none
  date: string;            // "YYYY-MM-DD", or "" for none
  time: string;            // "HH:MM", or ""
}

interface Entry {
  id: number;
  entryType: EntryType;
  amountCentavos: number;
  category: string;
  note: string | null;
  occurredAt: string;      // "YYYY-MM-DDTHH:MM", local time
}

interface Overview {
  entries: Entry[];        // newest first
  hasMore: boolean;
  balanceCentavos: number; // covers all entries, not only those returned
}

interface CategoryOption { key: string; label: string }
interface Categories { income: CategoryOption[]; expense: CategoryOption[] }

type Field = "amount" | "category" | "note" | "dateTime";

type CommandError =
  | { kind: "validation"; fields: { field: Field; message: string }[] }
  | { kind: "notFound"; message: string }
  | { kind: "storage"; message: string };
```

## Commands

| Command | Arguments | Returns | Errors |
|---|---|---|---|
| `list_categories` | none | `Categories` | none |
| `get_overview` | `{ limit: number }` | `Overview` | `storage` |
| `create_entry` | `{ input: EntryInput }` | `Entry` | `validation`, `storage` |
| `update_entry` | `{ id: number, input: EntryInput }` | `Entry` | `validation`, `notFound`, `storage` |
| `delete_entry` | `{ id: number }` | `null` | `notFound`, `storage` |

## Guarantees

- `validation` lists every invalid field, with at most one message each, saying how to fix it.
- A command that returns an error has changed nothing.
- `get_overview` reads the entries and balance from the same point in time.
- `storage` messages are safe to show to users and contain no file paths or SQL.
- With no date and time, `create_entry` uses the current minute and `update_entry` keeps the stored
  value. `update_entry` accepts the stored value unchanged, even if it is now in the future.
- A database that cannot be opened is never replaced or erased.
- The database opens on first use. If that fails, the command returns `storage` and the next call
  tries again.
