import { invoke } from "@tauri-apps/api/core";
import type {
  Account,
  AccountEdit,
  AccountInput,
  Budget,
  BudgetInput,
  BudgetPreview,
  Categories,
  CommandError,
  CommandResult,
  DateRange,
  DueLoan,
  EditableEntry,
  EntryInput,
  Loan,
  LoanEntry,
  LoanInput,
  LoanPreview,
  Look,
  Mode,
  Overview,
  PaymentInput,
} from "./types";

const UNEXPECTED_ERROR: CommandError = {
  kind: "storage",
  message: "Something went wrong. Please try again.",
};

/** Dark in the standard theme when nothing was ever chosen. */
export function getLook(): Promise<CommandResult<Look>> {
  return runCommand("get_look");
}

/** Of choices that are being saved at the same time, the one with the highest number stays. */
export function setLook(look: Look, choice: number): Promise<CommandResult<null>> {
  return runCommand("set_look", { look, choice });
}

/** Gives what is around the page the mode too: the edges of the window, and what the system draws. */
export function setWindowMode(mode: Mode): Promise<CommandResult<null>> {
  return runCommand("set_window_mode", { mode });
}

export function listCategories(): Promise<CommandResult<Categories>> {
  return runCommand("list_categories");
}

/** `loanId` is the loan whose details are open, or null. */
export function getOverview(
  limit: number,
  loanId: number | null,
): Promise<CommandResult<Overview>> {
  return runCommand("get_overview", { limit, loanId });
}

export function createAccount(input: AccountInput): Promise<CommandResult<Account>> {
  return runCommand("create_account", { input });
}

export function updateAccount(id: number, input: AccountEdit): Promise<CommandResult<Account>> {
  return runCommand("update_account", { id, input });
}

export function deleteAccount(id: number): Promise<CommandResult<null>> {
  return runCommand("delete_account", { id });
}

export function createEntry(input: EntryInput): Promise<CommandResult<EditableEntry>> {
  return runCommand("create_entry", { input });
}

export function updateEntry(id: number, input: EntryInput): Promise<CommandResult<EditableEntry>> {
  return runCommand("update_entry", { id, input });
}

export function deleteEntry(id: number): Promise<CommandResult<null>> {
  return runCommand("delete_entry", { id });
}

export function createBudget(input: BudgetInput): Promise<CommandResult<Budget>> {
  return runCommand("create_budget", { input });
}

/** Replaces every value of a budget, with all of its planned expenses. */
export function updateBudget(id: number, input: BudgetInput): Promise<CommandResult<Budget>> {
  return runCommand("update_budget", { id, input });
}

export function deleteBudget(id: number): Promise<CommandResult<null>> {
  return runCommand("delete_budget", { id });
}

/** Works out what the form shows about its values. Nothing is saved. */
export function previewBudget(input: BudgetInput): Promise<CommandResult<BudgetPreview>> {
  return runCommand("preview_budget", { input });
}

/** What is due on these days. Nothing while the dates are not valid or not in order. */
export function listDueLoans({ startDate, endDate }: DateRange): Promise<CommandResult<DueLoan[]>> {
  return runCommand("list_due_loans", { startDate, endDate });
}

export function createLoan(input: LoanInput): Promise<CommandResult<Loan>> {
  return runCommand("create_loan", { input });
}

/** Replaces everything about a loan without payments. Its kind stays the same. */
export function updateLoan(id: number, input: LoanInput): Promise<CommandResult<Loan>> {
  return runCommand("update_loan", { id, input });
}

/** The only change that a loan with payments can have. */
export function renameLoan(id: number, name: string): Promise<CommandResult<Loan>> {
  return runCommand("rename_loan", { id, name });
}

/** Deletes a loan with everything that it changed in balances. */
export function deleteLoan(id: number): Promise<CommandResult<null>> {
  return runCommand("delete_loan", { id });
}

/** Works out what the form shows about its values. Nothing is saved. */
export function previewLoan(input: LoanInput): Promise<CommandResult<LoanPreview>> {
  return runCommand("preview_loan", { input });
}

/** Records a payment of a loan, or that a part of one was paid back. */
export function createPayment(
  loanId: number,
  input: PaymentInput,
): Promise<CommandResult<LoanEntry>> {
  return runCommand("create_payment", { loanId, input });
}

/** `id` is that of the payment, not of its loan. */
export function deletePayment(id: number): Promise<CommandResult<null>> {
  return runCommand("delete_payment", { id });
}

/** Runs a Rust command. A failure is returned, not thrown, so that callers have to handle it. */
export async function runCommand<Value>(
  name: string,
  args?: Record<string, unknown>,
): Promise<CommandResult<Value>> {
  try {
    return { ok: true, value: await invoke<Value>(name, args) };
  } catch (error) {
    return { ok: false, error: isCommandError(error) ? error : UNEXPECTED_ERROR };
  }
}

function isCommandError(error: unknown): error is CommandError {
  const kinds: unknown[] = [
    "validation",
    "notFound",
    "inUse",
    "storage",
  ] satisfies CommandError["kind"][];
  return typeof error === "object" && error !== null && "kind" in error && kinds.includes(error.kind);
}
