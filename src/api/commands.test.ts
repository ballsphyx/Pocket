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
import loan from "../../tests/fixtures/loan.json";
import loanDetails from "../../tests/fixtures/loan-details.json";
import loanEntry from "../../tests/fixtures/loan-entry.json";
import loanInput from "../../tests/fixtures/loan-input.json";
import loanPreview from "../../tests/fixtures/loan-preview.json";
import inUseError from "../../tests/fixtures/in-use-error.json";
import notFoundError from "../../tests/fixtures/not-found-error.json";
import overview from "../../tests/fixtures/overview.json";
import paymentInput from "../../tests/fixtures/payment-input.json";
import storageError from "../../tests/fixtures/storage-error.json";
import transfer from "../../tests/fixtures/transfer.json";
import transferInput from "../../tests/fixtures/transfer-input.json";
import validationError from "../../tests/fixtures/validation-error.json";
import {
  createBudget,
  createLoan,
  createPayment,
  deleteBudget,
  deleteLoan,
  deletePayment,
  getOverview,
  listDueLoans,
  previewBudget,
  previewLoan,
  renameLoan,
  runCommand,
  updateBudget,
  updateLoan,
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
  DueLoan,
  Entry,
  EntryInput,
  FieldError,
  Loan,
  LoanDetails,
  LoanEntry,
  LoanInput,
  LoanPreview,
  Overview,
  PaymentInput,
  PlannedExpense,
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

  it("are filled in with the loans that are due on their dates", async () => {
    const handleCommand = vi.fn(() => budget.nextDueLoans);
    mockIPC(handleCommand);

    expect(await listDueLoans(budget)).toEqual({ ok: true, value: budget.nextDueLoans });

    expect(handleCommand).toHaveBeenCalledExactlyOnceWith("list_due_loans", {
      startDate: "2026-12-20",
      endDate: "2027-01-05",
    });
  });
});

describe("the overview", () => {
  it.each([null, 12])("is read with the open loan %s", async (loanId) => {
    const handleCommand = vi.fn(() => overview);
    mockIPC(handleCommand);

    expect(await getOverview(100, loanId)).toEqual({ ok: true, value: overview });

    expect(handleCommand).toHaveBeenCalledExactlyOnceWith("get_overview", { limit: 100, loanId });
  });
});

describe("loans", () => {
  it("are edited, renamed, and deleted with their payments by ID", async () => {
    const handleCommand = vi.fn((command: string) => (command.startsWith("delete") ? null : loan));
    mockIPC(handleCommand);

    expect(await updateLoan(12, loanInput as LoanInput)).toEqual({ ok: true, value: loan });
    expect(await renameLoan(12, "Anna")).toEqual({ ok: true, value: loan });
    expect(await deleteLoan(12)).toEqual({ ok: true, value: null });
    expect(await deletePayment(31)).toEqual({ ok: true, value: null });

    expect(handleCommand.mock.calls).toEqual([
      ["update_loan", { id: 12, input: loanInput }],
      ["rename_loan", { id: 12, name: "Anna" }],
      ["delete_loan", { id: 12 }],
      ["delete_payment", { id: 31 }],
    ]);
  });

  it("are created and previewed with the values of the form", async () => {
    const handleCommand = vi.fn((command: string) =>
      command === "create_loan" ? loan : loanPreview,
    );
    mockIPC(handleCommand);

    expect(await createLoan(loanInput as LoanInput)).toEqual({ ok: true, value: loan });
    expect(await previewLoan(loanInput as LoanInput)).toEqual({ ok: true, value: loanPreview });

    expect(handleCommand).toHaveBeenNthCalledWith(1, "create_loan", { input: loanInput });
    expect(handleCommand).toHaveBeenNthCalledWith(2, "preview_loan", { input: loanInput });
  });

  it("get their payments by their ID", async () => {
    const handleCommand = vi.fn(() => loanEntry);
    mockIPC(handleCommand);

    expect(await createPayment(7, paymentInput)).toEqual({ ok: true, value: loanEntry });

    expect(handleCommand).toHaveBeenCalledExactlyOnceWith("create_payment", {
      loanId: 7,
      input: paymentInput,
    });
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
    expectTypeOf<keyof typeof loanEntry>().toEqualTypeOf<keyof Entry>();
    expectTypeOf(loanEntry).toExtend<AsRead<LoanEntry>>();
    expectTypeOf<LoanEntry>().toExtend<Entry>();
    expectTypeOf<LoanEntry["entryType"]>().not.toExtend<EntryInput["entryType"]>();
    expectTypeOf<keyof typeof loan>().toEqualTypeOf<keyof Loan>();
    expectTypeOf(loan).toExtend<AsRead<Loan>>();
    expectTypeOf<keyof typeof loanDetails>().toEqualTypeOf<keyof LoanDetails>();
    expectTypeOf(loanDetails).toExtend<AsRead<LoanDetails>>();
    expectTypeOf<keyof typeof loanInput>().toEqualTypeOf<keyof LoanInput>();
    expectTypeOf(loanInput).toExtend<AsRead<LoanInput>>();
    expectTypeOf<keyof typeof loanPreview>().toEqualTypeOf<keyof LoanPreview>();
    expectTypeOf(loanPreview).toExtend<AsRead<LoanPreview>>();
    expectTypeOf<keyof typeof paymentInput>().toEqualTypeOf<keyof PaymentInput>();
    expectTypeOf(paymentInput).toExtend<AsRead<PaymentInput>>();
    expectTypeOf(transferInput).toExtend<AsRead<EntryInput>>();
    expectTypeOf<keyof typeof entryInput>().toEqualTypeOf<keyof EntryInput>();
    expectTypeOf(entryInput).toExtend<AsRead<EntryInput>>();
    expectTypeOf(entryInputRequiredOnly).toExtend<AsRead<EntryInput>>();
    expectTypeOf<keyof typeof overview>().toEqualTypeOf<keyof Overview>();
    expectTypeOf(overview).toExtend<AsRead<Overview>>();
    expectTypeOf<keyof typeof budget>().toEqualTypeOf<keyof Budget>();
    expectTypeOf(budget).toExtend<AsRead<Budget>>();
    expectTypeOf<keyof (typeof budget.dueNotPlanned)[0]>().toEqualTypeOf<keyof DueLoan>();
    expectTypeOf<keyof (typeof budget.plannedExpenses)[0]>().toEqualTypeOf<keyof PlannedExpense>();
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
    expectTypeOf<
      "accountBalance" | "date" | "paymentCount" | "paidBeforeCount" | "nextDueDate"
    >().toExtend<FieldError["field"]>();
  });
});
