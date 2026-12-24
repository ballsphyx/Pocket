/** The shapes shared with Rust, described in contracts/tauri-commands.md. */

export type EntryType = "income" | "expense" | "transfer" | "adjustment";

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
  note: string | null;
  /** Local time as `YYYY-MM-DDTHH:MM`. */
  occurredAt: string;
}

export interface IncomeOrExpense extends SavedEntry {
  entryType: "income" | "expense";
  category: string;
  toAccountId: null;
}

/** Money that moved between two accounts, which is neither income nor an expense. */
export interface Transfer extends SavedEntry {
  entryType: "transfer";
  category: null;
  toAccountId: number;
}

/** What changed the balance of an account when the user edited it. */
export interface BalanceAdjustment extends SavedEntry {
  entryType: "adjustment";
  /** The difference: never 0, and negative when the balance went down. */
  amountCentavos: number;
  category: null;
  toAccountId: null;
  note: null;
}

/** What the entry form can change. A balance adjustment can only be deleted. */
export type EditableEntry = IncomeOrExpense | Transfer;

export type Entry = EditableEntry | BalanceAdjustment;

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
  /** The key of an expense category, or null for none. */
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
  category: string;
  plannedCentavos: number;
  spentCentavos: number;
  /** Negative when more is spent than planned. */
  leftCentavos: number;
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
  /** Of every category, whether it is planned or not. */
  spentCentavos: number;
  /** The part of it whose category is not planned. */
  notPlannedCentavos: number;
  /** Negative when more is spent than expected as income. */
  remainingCentavos: number;
  /** In the order of the categories. */
  plannedExpenses: PlannedExpense[];
  /** Up to 4, the largest share of the plan spent first. */
  mostUsedCategories: string[];
  /** For a copy, or null if that would end too late. */
  nextRange: DateRange | null;
}

export interface BudgetPreset extends DateRange {
  key: "week" | "halfMonth" | "month" | "year";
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
  | "plannedAmount";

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
