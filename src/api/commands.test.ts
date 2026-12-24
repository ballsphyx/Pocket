import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import account from "../../tests/fixtures/account.json";
import accountEditInput from "../../tests/fixtures/account-edit-input.json";
import accountInput from "../../tests/fixtures/account-input.json";
import adjustment from "../../tests/fixtures/adjustment.json";
import budget from "../../tests/fixtures/budget.json";
import budgetInput from "../../tests/fixtures/budget-input.json";
import budgetPreview from "../../tests/fixtures/budget-preview.json";
import categories from "../../tests/fixtures/categories.json";
import entry from "../../tests/fixtures/entry.json";
import entryInput from "../../tests/fixtures/entry-input.json";
import entryInputRequiredOnly from "../../tests/fixtures/entry-input-required-only.json";
import entryWithoutNote from "../../tests/fixtures/entry-without-note.json";
import inUseError from "../../tests/fixtures/in-use-error.json";
import notFoundError from "../../tests/fixtures/not-found-error.json";
import overview from "../../tests/fixtures/overview.json";
import storageError from "../../tests/fixtures/storage-error.json";
import transfer from "../../tests/fixtures/transfer.json";
import transferInput from "../../tests/fixtures/transfer-input.json";
import validationError from "../../tests/fixtures/validation-error.json";
import {
  createBudget,
  deleteBudget,
  previewBudget,
  runCommand,
  updateBudget,
} from "./commands";
import type {
  Account,
  AccountEdit,
  AccountInput,
  BalanceAdjustment,
  Budget,
  BudgetInput,
  BudgetPreview,
  Categories,
  Entry,
  EntryInput,
  FieldError,
  Overview,
} from "./types";

afterEach(clearMocks);

describe("runCommand", () => {
  it("passes the arguments on and returns the value", async () => {
    const handleCommand = vi.fn(() => entry);
    mockIPC(handleCommand);

    const result = await runCommand("find_entry", { id: 7 });

    expect(handleCommand).toHaveBeenCalledWith("find_entry", { id: 7 });
    expect(result).toEqual({ ok: true, value: entry });
  });

  it.each([
    ["validation", validationError],
    ["not-found", notFoundError],
    ["in-use", inUseError],
    ["storage", storageError],
  ])("returns a %s error as Rust sent it", async (_, error) => {
    mockIPC(() => Promise.reject(error));

    expect(await runCommand("find_entry")).toEqual({ ok: false, error });
  });

  it.each([
    ["text", "command find_entry not found"],
    ["an unknown kind", { kind: "network", message: "/home/someone/pocket.db" }],
    ["nothing", undefined],
  ])("turns an unexpected failure with %s into a plain message", async (_, failure) => {
    mockIPC(() => Promise.reject(failure));

    expect(await runCommand("find_entry")).toEqual({
      ok: false,
      error: { kind: "storage", message: "Something went wrong. Please try again." },
    });
  });
});

describe("budgets", () => {
  it("are created and previewed with the values of the form", async () => {
    const handleCommand = vi.fn((command: string) =>
      command === "create_budget" ? budget : budgetPreview,
    );
    mockIPC(handleCommand);

    expect(await createBudget(budgetInput)).toEqual({ ok: true, value: budget });
    expect(await previewBudget(budgetInput)).toEqual({ ok: true, value: budgetPreview });

    expect(handleCommand).toHaveBeenNthCalledWith(1, "create_budget", { input: budgetInput });
    expect(handleCommand).toHaveBeenNthCalledWith(2, "preview_budget", { input: budgetInput });
  });

  it("are updated and deleted by their ID", async () => {
    const handleCommand = vi.fn((command: string) => (command === "update_budget" ? budget : null));
    mockIPC(handleCommand);

    expect(await updateBudget(7, budgetInput)).toEqual({ ok: true, value: budget });
    expect(await deleteBudget(7)).toEqual({ ok: true, value: null });

    expect(handleCommand).toHaveBeenNthCalledWith(1, "update_budget", { id: 7, input: budgetInput });
    expect(handleCommand).toHaveBeenNthCalledWith(2, "delete_budget", { id: 7 });
  });
});

/** JSON files have no literal types, so "income" is read as any text. */
type AsRead<T> = T extends string
  ? string
  : T extends object
    ? { [Key in keyof T]: AsRead<T[Key]> }
    : T;

describe("types shared with Rust", () => {
  it("match the shared examples", () => {
    // `npm run typecheck` checks these; they do nothing when run
    expectTypeOf<keyof typeof entry>().toEqualTypeOf<keyof Entry>();
    expectTypeOf(entry).toExtend<AsRead<Entry>>();
    expectTypeOf(entryWithoutNote).toExtend<AsRead<Entry>>();
    expectTypeOf<keyof typeof transfer>().toEqualTypeOf<keyof Entry>();
    expectTypeOf(transfer).toExtend<AsRead<Entry>>();
    expectTypeOf<keyof typeof adjustment>().toEqualTypeOf<keyof Entry>();
    expectTypeOf(adjustment).toExtend<AsRead<BalanceAdjustment>>();
    expectTypeOf<BalanceAdjustment>().toExtend<Entry>();
    expectTypeOf<"adjustment">().not.toExtend<EntryInput["entryType"]>();
    expectTypeOf(transferInput).toExtend<AsRead<EntryInput>>();
    expectTypeOf<keyof typeof entryInput>().toEqualTypeOf<keyof EntryInput>();
    expectTypeOf(entryInput).toExtend<AsRead<EntryInput>>();
    expectTypeOf(entryInputRequiredOnly).toExtend<AsRead<EntryInput>>();
    expectTypeOf<keyof typeof overview>().toEqualTypeOf<keyof Overview>();
    expectTypeOf(overview).toExtend<AsRead<Overview>>();
    expectTypeOf<keyof typeof budget>().toEqualTypeOf<keyof Budget>();
    expectTypeOf(budget).toExtend<AsRead<Budget>>();
    expectTypeOf<keyof typeof budgetInput>().toEqualTypeOf<keyof BudgetInput>();
    expectTypeOf(budgetInput).toExtend<AsRead<BudgetInput>>();
    expectTypeOf<keyof typeof budgetPreview>().toEqualTypeOf<keyof BudgetPreview>();
    expectTypeOf(budgetPreview).toExtend<AsRead<BudgetPreview>>();
    expectTypeOf<keyof typeof account>().toEqualTypeOf<keyof Account>();
    expectTypeOf(account).toExtend<AsRead<Account>>();
    expectTypeOf<keyof typeof accountInput>().toEqualTypeOf<keyof AccountInput>();
    expectTypeOf(accountInput).toExtend<AsRead<AccountInput>>();
    expectTypeOf<keyof typeof accountEditInput>().toEqualTypeOf<keyof AccountEdit>();
    expectTypeOf(accountEditInput).toExtend<AsRead<AccountEdit>>();
    expectTypeOf(categories).toExtend<AsRead<Categories>>();
    expectTypeOf(validationError.fields).toExtend<AsRead<FieldError[]>>();
    expectTypeOf<"accountBalance">().toExtend<FieldError["field"]>();
  });
});
