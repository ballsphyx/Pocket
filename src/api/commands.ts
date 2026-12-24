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
  Entry,
  EntryInput,
  Overview,
} from "./types";

const UNEXPECTED_ERROR: CommandError = {
  kind: "storage",
  message: "Something went wrong. Please try again.",
};

export function listCategories(): Promise<CommandResult<Categories>> {
  return runCommand("list_categories");
}

export function getOverview(limit: number): Promise<CommandResult<Overview>> {
  return runCommand("get_overview", { limit });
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

export function createEntry(input: EntryInput): Promise<CommandResult<Entry>> {
  return runCommand("create_entry", { input });
}

export function updateEntry(id: number, input: EntryInput): Promise<CommandResult<Entry>> {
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
