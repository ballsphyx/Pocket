# Data Model: Log Income and Expenses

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

Creating and editing share one validation function. It receives the raw form values and the current
local time, and returns either a valid entry or every invalid field.

| Field | Rule | Spec |
|---|---|---|
| Amount | Surrounding spaces ignored. Digits with an optional `.` and one or two decimals. No sign, commas, or symbol. ₱0.01 to ₱999,999,999.99. | FR-003 |
| Category | Present, and valid for the entry type | FR-004 |
| Note | Surrounding spaces removed; empty becomes none; at most 500 Unicode characters | FR-006 |
| Date and time | Both or neither. A real date and time, no later than the current minute. Neither means the current minute. | FR-007, FR-008 |

## Lifecycle

```text
form values --create--> saved --edit--> saved
                          |
                          +--delete (confirmed)--> removed permanently
```

- A rejected or failed action leaves the stored data unchanged.
- Clearing the date and time while editing records the moment that edit is saved.
- Editing or deleting an entry that no longer exists returns a "not found" error.
