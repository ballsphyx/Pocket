# Contract: Tauri Commands

This adds to the commands of [003](../../003-manage-accounts/contracts/tauri-commands.md),
[004](../../004-edit-account-balance/contracts/tauri-commands.md), and [005](../../005-plan-budgets/contracts/tauri-commands.md). Everything else there still
applies, including the guarantees.

## Types

All dates are `YYYY-MM-DD`. What each value means and how it is calculated is in the [data model](../data-model.md).

```ts
type LoanKind = "installment" | "borrowed" | "lent";
type Interval = "daily" | "weekly" | "monthly" | "yearly";

interface LoanInput {                       // as shown in the form; fields that the kind does not have are ignored
  kind: LoanKind;
  name: string;
  amount: string;                           // the bill or the amount, without ₱, such as "1,500.00"
  accountId: number | null;                 // personal loans
  date: string;                             // personal loans
  isScheduled: boolean;                     // borrowed loans; installment loans always are
  paymentCount: string;                     // with a schedule
  interval: Interval;                       // with a schedule
  paidBeforeCount: string;                  // installment loans
  nextDueDate: string;                      // installment loans
  openedOn: string;                         // the day on which the form was opened
}

interface LoanPreview {                     // null for what cannot be calculated yet
  totalCentavos: number | null;
  paymentCentavos: number | null;           // of each payment; null without a schedule
  lastPaymentCentavos: number | null;       // only when it differs
}

interface PaymentInput {
  amount: string;                           // ignored for a scheduled loan
  accountId: number | null;
  date: string;
  shownLeftCentavos: number;                // what was left when the form was opened
}

interface Loan {
  id: number;
  kind: LoanKind;
  name: string;
  amountCentavos: number;                   // as entered
  accountId: number | null;                 // null for an installment loan, and so is date
  date: string | null;
  changedBalance: boolean;                  // whether borrowing or lending it did
  paymentCount: number | null;              // null without a schedule, and so are paidCount and interval
  paidCount: number | null;                 // includes paidBeforeCount
  paidBeforeCount: number;
  interval: Interval | null;
  totalCentavos: number;
  paidCentavos: number;
  leftCentavos: number;
  status: "open" | "overdue" | "paid";
  nextDueDate: string | null;               // the earliest unpaid one
  nextPaymentCentavos: number | null;       // its amount; null without a due date
  hasPayments: boolean;                     // recorded ones
  budgetCategory: CategoryOption | null;    // { key: "loan-12", label: "Ana's debt" }; null for a lent loan
  undoneChanges: {                          // what deleting it does to balances
    accountId: number;
    centavos: number;                       // never 0
  }[];
}

interface LoanDetails {
  loan: Loan;
  dueDates: {                               // in order, without payments already made
    number: number;                         // of all payments, so the first is paidBeforeCount + 1
    date: string;
    amountCentavos: number;
    status: "paid" | "overdue" | "unpaid";
  }[];
  history: LoanEntry[];                     // latest first
}

interface LoanEntry extends SavedEntry {    // one more kind of Entry
  entryType: "borrowing" | "lending" | "payment" | "repayment";
  loanId: number;
  category: null;
  toAccountId: null;
  note: null;
}

interface DueLoan {
  category: string;                         // such as "loan-12"
  label: string;
  dueCentavos: number;
}

interface Overview {                        // changed: these are new
  loans: Loan[];                            // in the order of the data model
  openLoan: LoanDetails | null;             // null when none was asked for, or when it no longer exists
}

interface PlannedExpense {                  // changed
  category: string;                         // also "loan-12"
  label: string;                            // new
  isLoanDeleted: boolean;                   // new; false for a category
  /* the amounts as before */
}

interface BudgetPreset extends DateRange {
  /* key as before */
  dueLoans: DueLoan[];                      // new
}

interface Budget {                          // changed: these are new
  nextDueLoans: DueLoan[];                  // due in nextRange; empty without one
  dueNotPlanned: DueLoan[];                 // empty for a budget that has ended
}

type Field = /* as before */
  | "date" | "paymentCount" | "paidBeforeCount" | "nextDueDate";
```

- Every `Entry` gets `loanId`, which is `null` for the types from before.
- When several saved loans have the same label, each label also has the total and, for a borrowed loan, the date: "Ana's debt (₱3,000.00, Dec 24, 2026)" and "Home Credit (₱18,000.00)". Those that are still the same are numbered: "Home Credit (₱18,000.00, no. 1)" and "Home Credit (₱18,000.00, no. 2)".
- The label of a deleted loan is the one it had last, followed by "(deleted)": "Ana's debt (deleted)".
- `openedOn` that is not a real date, or is after today, counts as today.
- Lists of loans in a budget are in the order in which the loans were added.
- `history` has no row for borrowing or lending that did not change a balance. The page shows that from `loan`.
- The name uses the field `name`, the bill and amounts `amount`, and accounts `account`. An amount that the account does not have uses `balance`.

## Commands

| Command | Arguments | Returns | Errors |
|---|---|---|---|
| `create_loan` (new) | `{ input: LoanInput }` | `Loan` | `validation`, `storage` |
| `update_loan` (new) | `{ id: number, input: LoanInput }` | `Loan` | `validation`, `notFound`, `inUse`, `storage` |
| `rename_loan` (new) | `{ id: number, name: string }` | `Loan` | `validation`, `notFound`, `storage` |
| `delete_loan` (new) | `{ id: number }` | `null` | `notFound`, `storage` |
| `preview_loan` (new) | `{ input: LoanInput }` | `LoanPreview` | None |
| `create_payment` (new) | `{ loanId: number, input: PaymentInput }` | `LoanEntry` | `validation`, `notFound`, `storage` |
| `delete_payment` (new) | `{ id: number }` | `null` | `notFound`, `storage` |
| `list_due_loans` (new) | `{ startDate: string, endDate: string }` | `DueLoan[]` | `storage` |
| `get_overview` (changed) | Also `loanId: number \| null` | Also has the new fields above | As before |
| `create_budget`, `update_budget` (changed) | A planned expense can have a loan | As before | As before |
| `update_entry`, `delete_entry` (changed) | As before | As before | Also `inUse` for an entry of a loan |

`list_due_loans` returns an empty list when the dates are not valid or not in order.

## Messages

| Field or error | Message |
|---|---|
| `name`, `amount` | As for the name of an account and the amount of an entry |
| `amount`, less than ₱0.01 for each payment | Enter a larger amount or fewer payments. Each payment has to be at least ₱0.01. |
| `amount`, more than is left | Only ₱300.00 is left. Enter that or less. |
| `account`, none | Choose an account. |
| `account` or `balance`, not enough money | As for an expense |
| `account`, less than a scheduled payment | This account has less than ₱1,500.00. Choose another one. |
| `date`, missing or not real | Enter a date that exists. |
| `date`, too early | Enter a date from January 1, 1900 or later. |
| `date`, after today | The date cannot be in the future. |
| `date` of a payment, before the personal loan | The date cannot be before the loan, which is from Dec 24, 2026. |
| `paymentCount` | Enter a whole number from 1 to 3,650. |
| `paymentCount`, too long | The last payment would be after December 31, 9999. Enter fewer payments. |
| `paidBeforeCount`, not a whole number | Enter a whole number, or 0 if there are none. |
| `paidBeforeCount`, too many | Enter less than the total payments. |
| `nextDueDate` | Enter a date that exists. / Enter a date from January 1, 1900 to December 31, 9999. |
| `notFound`, loan | This loan no longer exists. |
| `notFound`, payment | This payment no longer exists. |
| `notFound`, other amount left than shown, or already paid | This loan has changed since you opened this. Close it and look at the loan again. |
| `inUse`, `update_loan` with payments | This loan has payments. Delete them before you change anything but its name. |
| `inUse`, `update_entry` or `delete_entry` | This belongs to a loan. You can change it on the Loans page. |
| `plannedCategory`, a loan that is lent, paid, or gone, and not in this budget yet | Choose a category. |
| `inUse`, `delete_account`, only loans | GCash is used by 1 loan and 2 loan payments. Delete them on the Loans page first, or choose another account for a loan without payments. |
| `inUse`, `delete_account`, also others | GCash is used by 3 entries, 1 loan, and 2 loan payments. Delete the loans and loan payments on the Loans page first, or choose another account for a loan without payments. Then move or delete the rest. |

The advice about an account in use fits what uses it: "Delete it" for a single loan or payment, and the part about choosing another account only when there is a loan.

The kind of a saved loan cannot be changed. The form does not offer it, so `update_loan` ignores the kind that it is given.

## Guarantees

- Each command that changes something does so in one transaction, or changes nothing. This includes every change of a balance.
- The Total Balance is always the sum of the balances of all accounts.
- `paidCentavos + leftCentavos` is always `totalCentavos`, and so is the sum of all `dueDates` and the payments already made.
- `status` is `paid` exactly when `leftCentavos` is 0, and with a schedule, exactly when `paidCount` is `paymentCount`.
- `create_payment` never records a second payment for what the user saw as one, because `shownLeftCentavos` has to be right.
- Deleting a loan changes balances by exactly `undoneChanges`, and no budget, except that its payments no longer count as spent.
- Loans, budgets, accounts, and lists in one overview come from the same point in time, and all use the same `today`.
- `preview_loan` never opens the database and never fails. What it says about valid values is the same after saving them.
- Opening a database from before this feature changes no entry, transfer, account, balance, or budget, and gives an empty list of loans.
- Names and amounts of loans are never written to a log.
