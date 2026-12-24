# Data Model: Edit Account Balances

This changes the [003 data model](../003-manage-accounts/data-model.md). What is not mentioned here stays the same.

## Balance adjustment

A row of the SQLite table `entries`, whose `entry_type` is `adjustment`.

| Column | In a balance adjustment |
|---|---|
| `id` | As for every row. Gives the order in which rows were added. |
| `entry_type` | `adjustment`, which must never change once it is used |
| `amount_centavos` | The new balance minus the one saved before. Never zero, and negative when the balance went down. |
| `account_id` | The account whose balance was changed |
| `to_account_id`, `category`, `note` | Empty |
| `occurred_at` | The local date and time of saving, to the minute |

| `entry_type` | `amount_centavos` | `to_account_id` | `category` | `note` |
|---|---|---|---|---|
| `income`, `expense` | 1 to 99,999,999,999 | Empty | Required | Optional |
| `transfer` | 1 to 99,999,999,999 | Required, different from `account_id` | Empty | Optional |
| `adjustment` | Any whole number except 0 | Empty | Empty | Empty |

`CHECK` constraints cover this table as a second line of defence, as before.

## Balances

```text
balance of an account = its income - its expenses + transfers into it - transfers out of it
                        + its balance adjustments
Total Balance         = sum of the balances of all accounts, or 0 without accounts
```

A new adjustment is `entered balance - saved balance`, so the account then has exactly the entered balance.

## Existing data

Migration step 3, in one transaction, the first time that the new version opens the database:

1. Copy every row of `entries`, with its ID, into a table that also allows adjustments.
2. Replace the old table, keep its ID counter, and create the index again.

No row, account, or balance changes, and no adjustment is added. Steps 1 and 2 are not changed. Failure and older versions
behave as in 003.

## Validation

Every rule is checked in Rust, and every invalid field is reported at once.

| Input | Field | Rule | Spec |
|---|---|---|---|
| Edited account | Name, type | As in 003 | |
| Edited account | Balance | Digits with or without correctly placed commas, then an optional `.` and one or two decimals. ₱0.00 to ₱999,999,999.99. | FR-002, FR-003 |
| Edited account | Balance, same amount as when the form opened | Always accepted. Nothing is recorded. | FR-004 |
| New account | Balance | Cannot be given | FR-009 |
| Any entry | Type | Cannot be `adjustment`, and a saved adjustment cannot be edited | FR-018 |

## Saving an edited account

One transaction, which starts as a writer:

```text
read all accounts --> validate name, type, and balance --> any invalid? --> nothing changes
                                     |
                                     v
                    save name and type
                                     |
        balance changed in the form, and different from the saved one?
              | yes                                      | no
              v                                          v
     add one balance adjustment                  leave the balance alone
              |                                          |
              +-----------> return the account <---------+
```

## Lifecycle of a balance adjustment

```text
balance changed in the account form --save--> saved --delete (confirmed)--> removed permanently
```

It is never edited or moved. Deleting it changes the balance back by its amount, which can make the balance negative. An
account with adjustments is in use, so it cannot be deleted.

## Screen state

Kept in memory only.

| State | Change |
|---|---|
| Account form, when editing | Also the text of the balance, and the balance that the form opened with |
| Accounts page | Also the account whose card opened it, if any. Forgotten when a page is chosen in another way. |
