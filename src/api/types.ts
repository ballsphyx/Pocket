/** The shapes shared with Rust, described in contracts/tauri-commands.md. */

export type EntryType = "income" | "expense" | "transfer" | "adjustment" | LoanEntryType;

/** Why money moved because of a loan. */
export type LoanEntryType = "borrowing" | "lending" | "payment" | "repayment";

export interface EntryInput {
  entryType: EditableEntry["entryType"];
  /** As shown in the form, without ₱, such as "2,000.50". */
  amount: string;
  /** A category key, or null for none. Ignored for a transfer. */
  category: string | null;
  /** For a transfer, the account the money comes from. */
  accountId: number | null;
  /** The account a transfer goes to. Ignored for income and expenses. */
  toAccountId: number | null;
  note: string;
  /** `YYYY-MM-DD`, or "" for none. */
  date: string;
  /** `HH:MM`, or "" for none. */
  time: string;
}

interface SavedEntry {
  id: number;
  amountCentavos: number;
  /** For a transfer, the account the money comes from. */
  accountId: number;
  loanId: number | null;
  note: string | null;
  /** Local time as `YYYY-MM-DDTHH:MM`. */
  occurredAt: string;
}

export interface IncomeOrExpense extends SavedEntry {
  entryType: "income" | "expense";
  category: string;
  toAccountId: null;
  loanId: null;
}

/** Money that moved between two accounts, which is neither income nor an expense. */
export interface Transfer extends SavedEntry {
  entryType: "transfer";
  category: null;
  toAccountId: number;
  loanId: null;
}

/** What changed the balance of an account when the user edited it. */
export interface BalanceAdjustment extends SavedEntry {
  entryType: "adjustment";
  /** The difference: never 0, and negative when the balance went down. */
  amountCentavos: number;
  category: null;
  toAccountId: null;
  loanId: null;
  note: null;
}

/** Money that moved because of a loan. It can only be changed with that loan. */
export interface LoanEntry extends SavedEntry {
  entryType: LoanEntryType;
  category: null;
  toAccountId: null;
  loanId: number;
  note: null;
}

/** What the entry form can change. */
export type EditableEntry = IncomeOrExpense | Transfer;

/** What can be deleted in the list of entries. */
export type DeletableEntry = EditableEntry | BalanceAdjustment;

export type Entry = DeletableEntry | LoanEntry;

export type AccountType = "cash" | "eWallet" | "bank";

export interface Account {
  id: number;
  name: string;
  accountType: AccountType;
  balanceCentavos: number;
  /** Why it cannot be deleted, or null if it can. */
  inUseMessage: string | null;
  /** Why no expense or transfer can take money from it, or null if one can. */
  emptyMessage: string | null;
}

export interface AccountInput {
  name: string;
  accountType: AccountType | null;
}

/** The values of the form for a saved account, which also has its balance. */
export interface AccountEdit extends AccountInput {
  /** As shown in the form, without ₱, such as "2,000.50". */
  balance: string;
  /** The balance that the form opened with. Only a different one is a change. */
  shownBalanceCentavos: number;
}

/** All days from the first to the last, both included, as `YYYY-MM-DD`. */
export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface PlannedExpenseInput {
  /** The key of an expense category or of a loan, such as "loan-12", or null for none. */
  category: string | null;
  /** As shown in the form, without ₱, such as "2,000.50". */
  amount: string;
}

/** The values of the form for a budget. */
export interface BudgetInput extends DateRange {
  name: string;
  /** As shown in the form, without ₱, such as "2,000.50". */
  expectedIncome: string;
  plannedExpenses: PlannedExpenseInput[];
}

export interface PlannedExpense {
  /** The key of an expense category or of a loan. */
  category: string;
  /** Such as "Food" or "Ana's debt". */
  label: string;
  isLoanDeleted: boolean;
  plannedCentavos: number;
  spentCentavos: number;
  /** Negative when more is spent than planned. */
  leftCentavos: number;
}

/** A loan that the user owes, with what is due of it on the days of a range. */
export interface DueLoan {
  /** Its key, such as "loan-12". */
  category: string;
  label: string;
  dueCentavos: number;
}

export type BudgetStatus = "current" | "upcoming" | "ended";

export interface Budget extends DateRange {
  id: number;
  name: string;
  dayCount: number;
  status: BudgetStatus;
  /** Counts today. Null unless the budget is current. */
  daysLeft: number | null;
  expectedIncomeCentavos: number;
  /** The sum of the planned expenses. */
  plannedCentavos: number;
  receivedCentavos: number;
  /** Of every category and loan, whether it is planned or not. */
  spentCentavos: number;
  /** The part of it whose category or loan is not planned. */
  notPlannedCentavos: number;
  /** Negative when more is spent than expected as income. */
  remainingCentavos: number;
  /** In the order of the categories, and then loans in the order in which they were added. */
  plannedExpenses: PlannedExpense[];
  /** Up to 4, the largest share of the plan spent first. */
  mostUsedCategories: string[];
  /** For a copy, or null if that would end too late. */
  nextRange: DateRange | null;
  /** What is due in that range. */
  nextDueLoans: DueLoan[];
  /** What is due within its own dates, of loans that are not planned. Nothing once it has ended. */
  dueNotPlanned: DueLoan[];
}

export interface BudgetPreset extends DateRange {
  key: "week" | "halfMonth" | "month" | "year";
  dueLoans: DueLoan[];
}

/** What the form shows about its values before they are saved. */
export interface BudgetPreview {
  /** Null unless both dates are valid and in order. */
  dayCount: number | null;
  /** The sum of the amounts that are valid. */
  plannedCentavos: number;
  /** Negative when more is planned. Null without a valid expected income. */
  leftToPlanCentavos: number | null;
}

export type LoanKind = "installment" | "borrowed" | "lent";

export type Mode = "dark" | "light";

/** `sakura` is pink, and `standard` has neutral colors. */
export type Theme = "standard" | "sakura";

/** What decides about every color of the app. */
export interface Look {
  mode: Mode;
  theme: Theme;
}

export type Interval = "daily" | "weekly" | "monthly" | "yearly";

export interface Loan {
  id: number;
  kind: LoanKind;
  /** The store, lender, or person. */
  name: string;
  /** The bill of an installment loan, or the whole amount of a personal loan. */
  amountCentavos: number;
  /** Null for an installment loan, and so is `date`. */
  accountId: number | null;
  date: string | null;
  /** Whether borrowing or lending it did. */
  changedBalance: boolean;
  /** Null without scheduled payments, and so are `paidCount` and `interval`. */
  paymentCount: number | null;
  /** Includes `paidBeforeCount`. */
  paidCount: number | null;
  /** The payments that were made before the loan was added. */
  paidBeforeCount: number;
  interval: Interval | null;
  totalCentavos: number;
  paidCentavos: number;
  leftCentavos: number;
  status: "open" | "overdue" | "paid";
  /** The earliest one that is not paid. */
  nextDueDate: string | null;
  /** The amount that is due then. */
  nextPaymentCentavos: number | null;
  /** Whether any were recorded. */
  hasPayments: boolean;
  /** Null for a loan that others owe to the user. */
  budgetCategory: CategoryOption | null;
  /** What deleting it does to balances. No change is 0. */
  undoneChanges: BalanceChange[];
}

export interface BalanceChange {
  accountId: number;
  centavos: number;
}

/** What the user filled in. Fields that the kind does not have are ignored. */
export interface LoanInput {
  kind: LoanKind;
  name: string;
  /** The bill or the amount, without ₱, such as "1,500.00". */
  amount: string;
  accountId: number | null;
  date: string;
  /** Only for a borrowed loan. An installment loan always is. */
  isScheduled: boolean;
  paymentCount: string;
  interval: Interval;
  paidBeforeCount: string;
  nextDueDate: string;
  /** The day on which the form was opened. */
  openedOn: string;
}

/** Null for what cannot be calculated yet. */
export interface LoanPreview {
  totalCentavos: number | null;
  /** Of each payment. Null without a schedule. */
  paymentCentavos: number | null;
  /** Only when it differs. */
  lastPaymentCentavos: number | null;
}

export interface PaymentInput {
  /** Ignored for a loan with scheduled payments. */
  amount: string;
  accountId: number | null;
  date: string;
  /** What was left when the form was opened. */
  shownLeftCentavos: number;
}

export interface LoanDueDate {
  /** Its place among all payments, from 1. */
  number: number;
  date: string;
  amountCentavos: number;
  status: "paid" | "overdue" | "unpaid";
}

export interface LoanDetails {
  loan: Loan;
  /** In order, without payments that were made before the loan was added. */
  dueDates: LoanDueDate[];
  /** Latest first. */
  history: LoanEntry[];
}

export interface Overview {
  /** In the order in which they were added. */
  accounts: Account[];
  /** Newest first. */
  entries: Entry[];
  hasMore: boolean;
  /** The last 10 that were added, last added first, whatever their date and time. */
  recentlyAdded: Entry[];
  /** The sum of the balances of all accounts. */
  balanceCentavos: number;
  /** The day for which the budgets and presets were worked out, as `YYYY-MM-DD`. */
  today: string;
  /** Current ones first, then upcoming ones, and then ended ones. */
  budgets: Budget[];
  budgetPresets: BudgetPreset[];
  /** By their earliest unpaid due date, then those without one, and then paid ones. */
  loans: Loan[];
  /** Null when none was asked for, or when it no longer exists. */
  openLoan: LoanDetails | null;
}

export interface CategoryOption {
  key: string;
  label: string;
}

export type Categories = Record<IncomeOrExpense["entryType"], CategoryOption[]>;

export type Field =
  | "entryType"
  | "amount"
  /** The amount, when the account has less than that. */
  | "balance"
  | "category"
  | "account"
  | "toAccount"
  | "note"
  | "dateTime"
  | "name"
  | "accountType"
  /** The balance of an edited account. */
  | "accountBalance"
  | "startDate"
  | "endDate"
  | "expectedIncome"
  /** All planned expenses of a budget together. */
  | "plannedExpenses"
  /** The category and amount of one of them. */
  | "plannedCategory"
  | "plannedAmount"
  /** The date of a personal loan or a payment. */
  | "date"
  | "paymentCount"
  | "paidBeforeCount"
  | "nextDueDate";

export interface FieldError {
  field: Field;
  /** The row of the planned expense that this is about, from 0. */
  index?: number;
  message: string;
}

export type CommandError =
  | { kind: "validation"; fields: FieldError[] }
  | { kind: "notFound"; message: string }
  | { kind: "inUse"; message: string }
  | { kind: "storage"; message: string };

export type CommandResult<Value> =
  | { ok: true; value: Value }
  | { ok: false; error: CommandError };
