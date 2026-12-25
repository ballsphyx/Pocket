# Data Model: Manage Accounts

This changes the [001 data model](../001-log-income-expenses/data-model.md). What is not mentioned here stays
the same.

## Account

SQLite table `accounts`:

| Column | Type | Rules |
|---|---|---|
| `id` | INTEGER | Primary key, autoincrement; gives the order in which accounts were added |
| `name` | TEXT | Required; one line of 1 to 50 characters, without surrounding spaces and with single spaces inside |
| `name_key` | TEXT | Required; unique; the name in lower case, made by Rust |
| `account_type` | TEXT | Required; `cash`, `eWallet`, or `bank` |

The stored type keys must never change once accounts use them. They are shown as "Cash", "E-wallet", and "Bank".

## Entry

SQLite table `entries`. A row is income, an expense, or a transfer.

| Column | Change |
|---|---|
| `entry_type` | Also accepts `transfer`, since [004](../004-edit-account-balance/data-model.md) `adjustment`, and since [006](../006-track-loans/data-model.md) four types for loans |
| `account_id` | New. Required; refers to `accounts`. For a transfer, the account it comes from. |
| `to_account_id` | New. Refers to `accounts`. Only for a transfer: the account it goes to. |
| `category` | Now empty for a transfer; still required for income and expenses |

| `entry_type` | `account_id` | `to_account_id` | `category` |
|---|---|---|---|
| `income`, `expense` | Required | Empty | Required |
| `transfer` | Required | Required, different from `account_id` | Empty |

`CHECK` constraints and foreign keys cover this table as a second line of defence. The index for the list order
stays the same. No other index is needed for the expected number of rows.

## Balances

Derived, never stored, in whole centavos. They may be negative, but no new expense or transfer makes them so.

```text
balance of an account = its income - its expenses + transfers into it - transfers out of it
Total Balance         = sum of the balances of all accounts, or 0 without accounts
```

A transfer adds and subtracts the same amount, so it never changes the Total Balance.

Since [004](../004-edit-account-balance/data-model.md), balance adjustments are also part of the balance of an account, and since
[006](../006-track-loans/data-model.md), so are borrowing, lending, and payments of loans.

## Existing data

Migration step 2, in one transaction, the first time that the new version opens the database:

1. Create `accounts`.
2. If there are entries, add the account "Cash" of type `cash`.
3. Copy every entry, with its ID, into a table with the new columns, in the account "Cash".
4. Replace the old table, keep its ID counter, and create the index again.

Step 1 of the migrations, which has been released, is not changed. An older version of the app cannot open the
database afterwards. It says so and leaves the file as it is. No copy is made first.

If this step fails, the database does not open: every command that uses it returns the same `storage` error as for a damaged
file, nothing has changed, and the next call tries again.

## Validation

Every rule is checked in Rust, and every invalid field is reported at once.

| Input | Field | Rule | Spec |
|---|---|---|---|
| Account | Name | Surrounding spaces removed, and each run of spaces or line breaks inside made one space; then 1 to 50 Unicode code points; not the name of another account, ignoring case. An account's own name is accepted when editing it. | FR-002 |
| Account | Type | One of the three | FR-001 |
| Entry, transfer | Account | An account that exists | FR-012, FR-022 |
| Expense, transfer | Account | Has more than ₱0.00 without the stored entry, or is the one that the stored expense or transfer already takes from | FR-041 |
| Expense, transfer | Amount | At most what the account has without the stored entry, or what the stored one already takes from the same account | FR-041 |
| Transfer | To account | An account that exists, different from the other one | FR-022 |
| Income, expense | Category | As before. Ignored for a transfer. | |
| Any edit | Type | Income and expense can change into each other. A transfer stays a transfer. | FR-037 |

The amount, note, and date and time have the same rules for all three types.

## Lifecycle of an account

```text
form values --add--> saved, unused --edit--> saved
                       |        ^
        first entry or |        | last entry or transfer
              transfer v        | moved or deleted
                     saved, in use --edit--> saved

saved, unused --delete (confirmed)--> removed permanently
saved, in use --delete--> refused, whatever its balance
```

Adding, editing, and deleting an account, entry, or transfer each run in one transaction.

## Screen state

Kept in memory only.

| State | Change |
|---|---|
| Current page | Also `accounts` |
| Open dialog | Also the form for a new account, the form for editing one, and the question or explanation before deleting one |
| Overview | Also holds the accounts, since [005](../005-plan-budgets/data-model.md) the budgets, and since [006](../006-track-loans/data-model.md) the loans. All pages show the same state, so trying again on one updates all. |
| Log form | Also the chosen account and the account a transfer goes to. With exactly one account, a new entry starts with it chosen, which does not count as a change when closing. |

Switching the type in the Log form (FR-036):

| From | To | Cleared | Kept |
|---|---|---|---|
| Income or expense | The other | Category | Everything else, including the account |
| Income or expense | Transfer | Category | The account becomes "From" |
| Transfer | Income or expense | "To" | "From" becomes the account |

Error messages of the category and account fields are cleared when switching to or from "Transfer". The others stay.
Messages about too little money are cleared when switching to "Income", which needs none.
