# Data Model: Track Loans

This adds to the data models of [003](../003-manage-accounts/data-model.md), [004](../004-edit-account-balance/data-model.md), and
[005](../005-plan-budgets/data-model.md). What is not mentioned here stays the same.

## Loan

SQLite table `loans`.

| Column | Meaning | Rule |
|---|---|---|
| `id` | Gives the order in which loans were added. Never used again. | Set by the database |
| `kind` | `installment`, `borrowed`, or `lent` | Never changes |
| `name` | Store, lender, or person | 1 to 50 characters. Not unique. |
| `amount_centavos` | The bill of an installment loan, or the whole amount of a personal loan | 1 to 99,999,999,999 |
| `account_id` | The account of a personal loan | Must exist. None for an installment loan. |
| `loan_date` | Date borrowed or lent, `YYYY-MM-DD` | None for an installment loan |
| `payment_count` | Total payments, or number of payments | 1 to 3,650. None without a schedule. |
| `paid_before_count` | Payments already made when the loan was added | 0 to `payment_count - 1`, and 0 for a personal loan |
| `next_due_date` | "Next payment due" as entered, `YYYY-MM-DD` | Only for an installment loan |
| `payment_interval` | `daily`, `weekly`, `monthly`, or `yearly` | Exactly when there is a `payment_count` |

`CHECK` constraints cover all of these as a second line of defence. An installment loan always has a schedule, and a lent loan never.

## Entry

Table `entries` gets a column `loan_id` and four types. A type of this list always has a loan, and every other type never has one.

| Type | When | Balance of its account |
|---|---|---|
| `borrowing` | A borrowed loan that is dated today is saved | + amount |
| `lending` | A lent loan that is dated today is saved | − amount |
| `payment` | The user pays a loan that they owe | − amount |
| `repayment` | The user is paid back a loan that they lent | + amount |

They have no category, note, or second account. `occurred_at` is the chosen date with the time of saving. A loan has at most one `borrowing` or `lending`, which
has the same amount, account, and date as the loan. A loan without one did not change a balance. Deleting a loan deletes its entries.

## Planned expense

Table `planned_expenses` stays the same. The new table `planned_loans` has the planned expenses that are for a loan. Its key is the budget and the loan together.

| Column | Meaning | Rule |
|---|---|---|
| `budget_id` | The budget it belongs to | Must exist. Deleting the budget deletes it. |
| `loan_id` | The loan | Stays after the loan is deleted |
| `deleted_loan_label` | What the loan was called in a budget, such as "Ana's debt" | Only once the loan is deleted |
| `amount_centavos` | What the user plans to pay | 1 to 99,999,999,999 |

A budget has at least one planned expense in both tables together.

## Calculated from a loan and its payments

Nothing here is stored.

```text
total        = bill × payment count            for an installment loan
             = amount                          for a personal loan
paid         = its payments or repayments + bill × paid before count
left         = total − paid
paid count   = paid before count + number of its payments             only with a schedule

due date k   = next due date + (k − 1) intervals                      installment: k = 1 … payment count − paid before count
             = date borrowed + k intervals                            borrowed:    k = 1 … payment count
             a month without that day: its last day
amount of k  = the k-th recorded payment                              when it is paid
             = left − amounts of the other unpaid ones                for the last one
             = bill, or amount ÷ payment count rounded down           otherwise
```

The k-th payment is by the order in which they were recorded. The due dates, with the payments already made, always add up to the total.

| Status | When |
|---|---|
| `paid` | left = 0 |
| `overdue` | The earliest unpaid due date is before today |
| `open` | Otherwise |

**Order of loans**: unpaid ones with a due date by the earliest unpaid one, then unpaid ones without, then paid ones. What is still the same: last added first.

**In a budget**: The label is the name for an installment loan, and "<name>'s debt" for a borrowed one. When several loans have the same label, each one also has its total and, for a borrowed loan, its date. Those that are still the same are numbered in the order in which they were added. The label of a deleted loan is what is saved in `deleted_loan_label`, followed by "(deleted)". Lent loans have none and are never in a budget. Loans come after the
categories, by the order in which they were added.

```text
due in a range   = for each loan that the user owes: sum of the amounts of its unpaid due dates in the range, when there is one
due, not planned = due in the range of the budget, without the loans that it plans     only while it is current or upcoming
spent of a loan  = its payments in the range of the budget
not planned      = as before, and payments of loans that are not planned
```

`borrowing`, `lending`, and `repayment` never count in a budget.

**In use**: An account is also in use by every loan that has it as `account_id`, and by every payment and repayment.

## Existing data

Migration step 5 creates `loans` and `planned_loans`, and moves the entries to a table with the new column and types, in one transaction. Every entry keeps its ID and values, and IDs of
deleted entries are still not used again. Failure and older versions behave as in 003.

## Validation

Every rule is checked in Rust, and every invalid field is reported at once.

| Field | Rule | Spec |
|---|---|---|
| Name | As for a budget | FR-006 |
| Bill or amount | As the amount of an entry. With scheduled payments, at least ₱0.01 for each. | FR-006 |
| Account | Exists. For lending that changes a balance, it also has enough money. This includes an edited loan that changed it on an earlier day. The limit is then what the account has without that loan. | FR-006, FR-019 |
| Date | Real, from January 1, 1900 to today. The saved date of an edited loan is always accepted. | FR-006 |
| Day on which the form was opened | Not entered by the user. If it is not a real date or is after today, today is used. | FR-018 |
| Payment count | Whole number from 1 to 3,650, and the last due date is not after December 31, 9999 | FR-006 |
| Payments already made | Whole number from 0 to one less than the payment count. Only checked when that is valid. | FR-006 |
| Next payment due | Real, from January 1, 1900 to December 31, 9999 | FR-006 |
| Amount of a payment | Only without a schedule: as the amount of an entry, and at most what is left | FR-016 |
| Account of a payment | Exists. For a loan that the user owes, it also has enough money. | FR-015, FR-019 |
| Date of a payment | As the date of a loan, and not before that of a personal loan | FR-015 |
| Loan in a budget | Owed by the user and not paid, or already in this budget. At most once. | FR-024 |

Fields that the chosen kind does not have are ignored.

## Lifecycle

```text
form --save--> open <--------- payments --------> paid
                |   (overdue when a due date passes)
                +-- edit, without payments: everything but the kind
                +-- edit, with payments: only the name
                +-- delete (confirmed) --> removed, with its entries; its planned amounts keep the label
payment: recorded --delete (confirmed)--> removed. Never edited.
```

Each arrow is one transaction, together with its change of a balance. Deleting a paid loan's payment opens it again.

## Screen state

Kept in memory only.

| State | Change |
|---|---|
| Overview | Also the loans, and the loan whose details are open |
| Loans page | Which loan is open, and which of its due dates and history are shown |
| Loan form | The kind, the switch, the text of every field, the day it was opened, and the latest preview |
| Payment form | Its fields, and what was left when it was opened |
| Budget form | Also which rows were filled in by themselves, and which loans the user removed |
