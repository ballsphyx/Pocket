# Data Model: Log Income and Expenses

> **Changed by [Accounts and Transfers](../003-manage-accounts/data-model.md) (003):** `entries` also
> holds transfers and the account of each entry, so `category` can be empty. There is a new table, `accounts`.
> Transfers do not count toward the Total Balance.

## Entry

SQLite table `entries`:

| Column | Type | Rules |
|---|---|---|
| `id` | INTEGER | Primary key, autoincrement; never reused |
| `entry_type` | TEXT | Required; `income` or `expense` |
| `amount_centavos` | INTEGER | Required; 1 to 99,999,999,999 |
| `category` | TEXT | Required; a category key valid for `entry_type` |
| `note` | TEXT | Optional; 1 to 500 characters, otherwise NULL |
| `occurred_at` | TEXT | Required; local time as `YYYY-MM-DDTHH:MM` |

- An index on (`occurred_at` DESC, `id` DESC) supports the list order.
- `CHECK` constraints cover the entry type and amount range as a second line of defence. Rust
  validates everything first.

## Category

Fixed in Rust and not stored in a table.

| Entry type | Keys, in display order |
|---|---|
| `expense` | `food`, `transport`, `housing`, `utilities`, `health`, `shopping`, `entertainment`, `education`, `other` |
| `income` | `salary`, `business`, `investments`, `gifts`, `other` |

Labels are the capitalized keys.

## Total Balance

Derived, never stored: the sum of income centavos minus the sum of expense centavos, or 0 with no
entries. It may be negative.

## Validation

Creating and editing share one validation function. It receives the raw form values, the current
local time, and, for an edit, the entry's stored date and time. It returns either a valid entry or every invalid field.

| Field | Rule | Spec |
|---|---|---|
| Amount | Surrounding spaces ignored. Digits, with or without correctly placed commas, then an optional `.` and one or two decimals. No sign or symbol. ₱0.01 to ₱999,999,999.99. | FR-003 |
| Category | Present, and valid for the entry type | FR-004 |
| Note | Surrounding spaces and line breaks removed; empty becomes none; at most 500 Unicode code points | FR-006 |
| Date and time | Both or neither. A real date and time from 1900-01-01 to the current minute. Neither means the current minute for a new entry, or the stored value for an edit. An edit also accepts its unchanged stored value, even if it is now in the future. | FR-007, FR-008 |

## Lifecycle

```text
form values --create--> saved --edit--> saved
                          |
                          +--delete (confirmed)--> removed permanently
```

- A rejected or failed action leaves the stored data unchanged.
- Clearing the date and time while editing keeps the stored value.
- Each change runs in one transaction, so an interruption leaves it fully applied or not applied.
- Editing or deleting an entry that no longer exists returns a "not found" error.
