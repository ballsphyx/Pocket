import { clearMocks } from "@tauri-apps/api/mocks";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { mockCommands } from "./api/mock-commands";
import type {
  Account,
  Budget,
  Entry,
  IncomeOrExpense,
  Loan,
  LoanEntry,
  Transfer,
} from "./api/types";
import {
  ADJUSTMENT,
  ANA,
  BEN,
  DECEMBER,
  EMPTY_OVERVIEW,
  GCASH,
  HOME_CREDIT,
  HOME_CREDIT_DETAILS,
  HOME_CREDIT_DUE,
  LOAN_PAYMENT,
  pressEscape,
  setWindowWidth,
  WALLET,
} from "./test-helpers";

const STORAGE_ERROR = { kind: "storage", message: "Your saved entries could not be opened." };

const lunch: IncomeOrExpense = {
  id: 1,
  entryType: "expense",
  amountCentavos: 1250,
  category: "food",
  accountId: 1,
  toAccountId: null,
  loanId: null,
  note: "Lunch",
  occurredAt: "2026-12-23T18:30",
};

// The day of the example budgets. Only the date is mocked, and time goes on
beforeEach(() => vi.setSystemTime(new Date("2026-12-24T12:00")));
afterEach(() => {
  vi.useRealTimers();
  clearMocks();
});

function overviewOf(entries: Entry[], hasMore = false, balanceCentavos = -1250) {
  return {
    ...EMPTY_OVERVIEW,
    accounts: [WALLET],
    entries,
    hasMore,
    recentlyAdded: entries,
    balanceCentavos,
  };
}

async function openIncomeExpense() {
  await userEvent.click(screen.getByRole("button", { name: "Income/Expense" }));
}

async function openAccounts() {
  await userEvent.click(screen.getByRole("button", { name: "Accounts" }));
}

async function openBudgets() {
  await userEvent.click(screen.getByRole("button", { name: "Budget" }));
}

async function openLoans() {
  await userEvent.click(screen.getByRole("button", { name: "Loans" }));
}

async function openHome() {
  await userEvent.click(screen.getByRole("button", { name: /^Pocket/ }));
}

async function openNewEntry() {
  await userEvent.click(await screen.findByRole("button", { name: "Log entry" }));
  return within(screen.getByRole("dialog", { name: "New entry" }));
}

async function logExpense(amount: string) {
  await openNewEntry();
  await userEvent.type(screen.getByRole("textbox", { name: "Amount" }), amount);
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Category" }), "Food");
  await userEvent.click(screen.getByRole("button", { name: "Save expense" }));
}

function entriesSection() {
  return within(screen.getByRole("region", { name: "Entries" }));
}

describe("App", () => {
  describe("loading entries", () => {
    it("says that entries are loading until they are ready", async () => {
      const { promise, resolve } = Promise.withResolvers();
      mockCommands({ get_overview: () => promise });

      render(<App />);

      await openIncomeExpense();

      expect(await screen.findByText("Loading your entries…")).toBeVisible();
      expect(screen.queryByText(/log your first entry/i)).not.toBeInTheDocument();
      resolve(overviewOf([lunch]));
      expect(await screen.findByText("Lunch")).toBeVisible();
      expect(screen.queryByText("Loading your entries…")).not.toBeInTheDocument();
    });

    it("asks for the newest 100 entries", async () => {
      const getOverview = vi.fn(() => overviewOf([lunch]));
      mockCommands({ get_overview: getOverview });

      render(<App />);

      await openIncomeExpense();
      await screen.findByText("Lunch");

      expect(getOverview).toHaveBeenCalledExactlyOnceWith({ limit: 100, loanId: null });
    });

    it("invites the user to log a first entry when there are none", async () => {
      mockCommands();

      render(<App />);

      await openIncomeExpense();

      expect(await screen.findByText(/log your first entry/i)).toBeVisible();
    });

    it("offers to try again after a failure, and never shows an empty list instead", async () => {
      const getOverview = vi
        .fn()
        .mockRejectedValueOnce(STORAGE_ERROR)
        .mockReturnValueOnce(overviewOf([lunch]));
      mockCommands({ get_overview: getOverview });

      render(<App />);

      await openIncomeExpense();

      expect(await screen.findByRole("alert")).toHaveTextContent(STORAGE_ERROR.message);
      expect(screen.queryByText(/log your first entry/i)).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByText("Lunch")).toBeVisible();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("moves to the list once the pressed button is gone", async () => {
      const getOverview = vi
        .fn()
        .mockRejectedValueOnce(STORAGE_ERROR)
        .mockReturnValueOnce(overviewOf([lunch]));
      mockCommands({ get_overview: getOverview });
      render(<App />);
      await openIncomeExpense();

      await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
      await screen.findByText("Lunch");

      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();
    });

    it("offers to log an entry only once the categories are loaded", async () => {
      const listCategories = vi
        .fn()
        .mockRejectedValueOnce("unexpected")
        .mockReturnValueOnce({ income: [], expense: [] });
      mockCommands({ list_categories: listCategories });

      render(<App />);

      await openIncomeExpense();
      const tryAgain = await screen.findByRole("button", { name: "Try again" });
      expect(screen.queryByRole("button", { name: "Log entry" })).not.toBeInTheDocument();
      await userEvent.click(tryAgain);

      expect(await screen.findByRole("button", { name: "Log entry" })).toBeVisible();
    });
  });

  describe("showing more entries", () => {
    it("shows 100 more at a time", async () => {
      const getOverview = vi.fn(({ limit }: Record<string, unknown>) =>
        overviewOf([lunch], Number(limit) < 300),
      );
      mockCommands({ get_overview: getOverview });
      render(<App />);
      await openIncomeExpense();

      await userEvent.click(await screen.findByRole("button", { name: "Show more" }));
      await vi.waitFor(() => expect(getOverview).toHaveBeenLastCalledWith({ limit: 200, loanId: null }));
      await userEvent.click(screen.getByRole("button", { name: "Show more" }));
      await vi.waitFor(() => expect(getOverview).toHaveBeenLastCalledWith({ limit: 300, loanId: null }));

      await vi.waitFor(() =>
        expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument(),
      );
      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();
    });

    it("still shows them after another entry is saved", async () => {
      const getOverview = vi.fn(() => overviewOf([lunch], true));
      mockCommands({ get_overview: getOverview, create_entry: () => lunch });
      render(<App />);
      await openIncomeExpense();
      await userEvent.click(await screen.findByRole("button", { name: "Show more" }));

      await logExpense("5");

      await vi.waitFor(() => expect(getOverview).toHaveBeenCalledTimes(3));
      expect(getOverview).toHaveBeenLastCalledWith({ limit: 200, loanId: null });
    });
  });

  describe("the page", () => {
    it("shows only the entries on Income/Expense until the user logs one", async () => {
      mockCommands({ get_overview: () => overviewOf([lunch], false, 98_750) });

      render(<App />);

      await openIncomeExpense();

      expect(await screen.findByText("Lunch")).toBeVisible();
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
      expect(screen.queryByText("Total Balance")).not.toBeInTheDocument();
      expect(screen.queryByText("₱987.50")).not.toBeInTheDocument();
    });
  });

  describe("logging an entry", () => {
    it("closes without saving, and returns to the button, when it is cancelled", async () => {
      const createEntry = vi.fn();
      mockCommands({ create_entry: createEntry });
      render(<App />);
      await openIncomeExpense();
      const dialog = await openNewEntry();

      await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Log entry" })).toHaveFocus();
      expect(createEntry).not.toHaveBeenCalled();
    });

    it("starts empty again after an entry was discarded", async () => {
      mockCommands();
      render(<App />);
      await openIncomeExpense();
      const dialog = await openNewEntry();
      await userEvent.type(dialog.getByRole("textbox", { name: "Amount" }), "5");
      pressEscape();
      await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

      const reopened = await openNewEntry();

      expect(reopened.getByRole("textbox", { name: "Amount" })).toHaveValue("");
    });

    it("saves it, closes the form, confirms it, and lists it", async () => {
      const savedEntries: Entry[] = [];
      const createEntry = vi.fn(() => {
        savedEntries.push(lunch);
        return lunch;
      });
      mockCommands({
        create_entry: createEntry,
        get_overview: () => overviewOf([...savedEntries]),
      });
      render(<App />);
      await openIncomeExpense();

      await logExpense("12.50");

      expect(await entriesSection().findByText("₱12.50")).toBeVisible();
      expect(createEntry).toHaveBeenCalledExactlyOnceWith({
        input: {
          entryType: "expense",
          amount: "12.50",
          category: "food",
          accountId: 1,
          toAccountId: null,
          note: "",
          date: "",
          time: "",
        },
      });
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByRole("status")).toHaveTextContent(
        "Successfully logged Expense ₱12.50",
      );
      expect(screen.getByRole("button", { name: "Log entry" })).toHaveFocus();
    });

    it("keeps the values and moves to the first invalid field when it is refused", async () => {
      const getOverview = vi.fn(() => overviewOf([]));
      mockCommands({
        get_overview: getOverview,
        create_entry: () =>
          Promise.reject({
            kind: "validation",
            fields: [{ field: "amount", message: "Enter an amount of more than zero." }],
          }),
      });
      render(<App />);
      await openIncomeExpense();

      await logExpense("0");

      const amount = screen.getByRole("textbox", { name: "Amount" });
      expect(amount).toHaveAccessibleDescription("Enter an amount of more than zero.");
      expect(amount).toHaveValue("0");
      expect(amount).toHaveFocus();
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      expect(getOverview).toHaveBeenCalledOnce();
    });

    it("says that it was not saved when storing it fails", async () => {
      mockCommands({ create_entry: () => Promise.reject(STORAGE_ERROR) });
      render(<App />);
      await openIncomeExpense();

      await logExpense("12.50");

      expect(screen.getByRole("alert")).toHaveTextContent("Not saved.");
      expect(screen.getByRole("textbox", { name: "Amount" })).toHaveValue("12.50");
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
    });

    it("says that it was saved even when the list cannot be refreshed", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([]))
        .mockRejectedValueOnce(STORAGE_ERROR)
        .mockReturnValueOnce(overviewOf([lunch]));
      mockCommands({ get_overview: getOverview, create_entry: () => lunch });
      render(<App />);
      await openIncomeExpense();

      await logExpense("12.50");

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Your change was saved, but the list could not be updated.",
      );
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByRole("status")).toHaveTextContent(
        "Successfully logged Expense ₱12.50",
      );
      expect(screen.queryByText(/log your first entry/i)).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByText("Lunch")).toBeVisible();
    });

    it("shows the latest list when an earlier answer arrives late", async () => {
      const slow = Promise.withResolvers();
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([{ ...lunch, note: "Breakfast" }], true))
        .mockReturnValueOnce(slow.promise)
        .mockReturnValueOnce(overviewOf([lunch]));
      mockCommands({ get_overview: getOverview, create_entry: () => lunch });
      render(<App />);
      await openIncomeExpense();
      await userEvent.click(await screen.findByRole("button", { name: "Show more" }));
      await logExpense("12.50");
      expect(await screen.findByText("Lunch")).toBeVisible();

      await act(async () => slow.resolve(overviewOf([])));

      expect(screen.getByText("Lunch")).toBeVisible();
    });
  });

  describe("correcting an entry", () => {
    const NOT_FOUND = { kind: "notFound", message: "This no longer exists." };
    const corrected: Entry = { ...lunch, amountCentavos: 1_500 };

    async function openDialogWith(action: "Edit" | "Delete") {
      await userEvent.click(await screen.findByRole("button", { name: new RegExp(`^${action} `) }));
      return within(screen.getByRole("dialog"));
    }

    async function saveAmount(amount: string) {
      const dialog = await openDialogWith("Edit");
      const field = dialog.getByRole("textbox", { name: "Amount" });
      await userEvent.clear(field);
      await userEvent.type(field, amount);
      await userEvent.click(dialog.getByRole("button", { name: "Save changes" }));
    }

    it("saves an edit, updates the screen, and confirms it", async () => {
      const updateEntry = vi.fn(() => corrected);
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([lunch], false, -1_250))
        .mockReturnValueOnce(overviewOf([corrected], false, -1_500));
      mockCommands({ get_overview: getOverview, update_entry: updateEntry });
      render(<App />);
      await openIncomeExpense();

      await saveAmount("15");

      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(updateEntry).toHaveBeenCalledExactlyOnceWith({
        id: lunch.id,
        input: {
          entryType: "expense",
          amount: "15",
          category: "food",
          accountId: 1,
          toAccountId: null,
          note: "Lunch",
          date: "2026-12-23",
          time: "18:30",
        },
      });
      expect(screen.getByRole("status")).toHaveTextContent(
        "Successfully updated Expense ₱15.00",
      );
      expect(entriesSection().getByText("₱15.00")).toBeVisible();
      expect(screen.getByRole("button", { name: /^Edit / })).toHaveFocus();
    });

    it("keeps the entry when an edit is cancelled", async () => {
      const updateEntry = vi.fn();
      mockCommands({ get_overview: () => overviewOf([lunch]), update_entry: updateEntry });
      render(<App />);
      await openIncomeExpense();
      await openDialogWith("Edit");

      pressEscape();

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(updateEntry).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: /^Edit / })).toHaveFocus();
    });

    it("deletes an entry, updates the screen, confirms it, and moves to the list", async () => {
      const deleteEntry = vi.fn(() => null);
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([lunch], false, -1_250))
        .mockReturnValueOnce(overviewOf([], false, 0));
      mockCommands({ get_overview: getOverview, delete_entry: deleteEntry });
      render(<App />);
      await openIncomeExpense();
      const dialog = await openDialogWith("Delete");

      await userEvent.click(dialog.getByRole("button", { name: "Delete entry" }));

      expect(await screen.findByText(/log your first entry/i)).toBeVisible();
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(deleteEntry).toHaveBeenCalledExactlyOnceWith({ id: lunch.id });
      expect(screen.getByRole("status")).toHaveTextContent(
        "Successfully deleted Expense ₱12.50",
      );
      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();
    });

    it("keeps the entry when deleting it is cancelled", async () => {
      const deleteEntry = vi.fn();
      mockCommands({ get_overview: () => overviewOf([lunch]), delete_entry: deleteEntry });
      render(<App />);
      await openIncomeExpense();
      const dialog = await openDialogWith("Delete");

      await userEvent.click(dialog.getByRole("button", { name: "Keep entry" }));

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(deleteEntry).not.toHaveBeenCalled();
      expect(screen.getByText("Lunch")).toBeVisible();
      expect(screen.getByRole("button", { name: /^Delete / })).toHaveFocus();
    });

    it("says that a change was saved when the list cannot be updated", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([lunch]))
        .mockRejectedValueOnce(STORAGE_ERROR)
        .mockReturnValueOnce(overviewOf([corrected]));
      mockCommands({ get_overview: getOverview, update_entry: () => corrected });
      render(<App />);
      await openIncomeExpense();

      await saveAmount("15");

      expect(await screen.findByRole("alert")).toHaveTextContent(/your change was saved/i);
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByRole("status")).toHaveTextContent(
        "Successfully updated Expense ₱15.00",
      );
      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();

      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await entriesSection().findByText("₱15.00")).toBeVisible();
    });

    it("explains that an entry is already gone, and updates the list", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([lunch]))
        .mockReturnValueOnce(overviewOf([], false, 0));
      mockCommands({
        get_overview: getOverview,
        delete_entry: () => Promise.reject(NOT_FOUND),
      });
      render(<App />);
      await openIncomeExpense();
      const dialog = await openDialogWith("Delete");

      await userEvent.click(dialog.getByRole("button", { name: "Delete entry" }));

      expect(await dialog.findByRole("alert")).toHaveTextContent("This no longer exists.");
      expect(await screen.findByText(/log your first entry/i)).toBeVisible();
      await userEvent.click(dialog.getByRole("button", { name: "Keep entry" }));
      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();
    });
  });

  describe("the pages", () => {
    const salary: Entry = {
      id: 2,
      entryType: "income",
      amountCentavos: 200_000,
      category: "salary",
      accountId: 1,
      toAccountId: null,
      loanId: null,
      note: "December pay",
      occurredAt: "2025-12-01T09:05",
    };

    it("opens on the home page, with the balance and the entries added last", async () => {
      mockCommands({
        get_overview: () => ({
          ...EMPTY_OVERVIEW,
          accounts: [WALLET],
          entries: [lunch, salary],
          hasMore: false,
          recentlyAdded: [salary, lunch],
          balanceCentavos: 198_750,
        }),
      });

      render(<App />);

      expect(await screen.findByText("₱1,987.50")).toBeVisible();
      const rows = within(screen.getByRole("region", { name: "Recently added" }));
      expect(rows.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
        expect.stringContaining("December pay"),
        expect.stringContaining("Lunch"),
      ]);
      expect(screen.queryByRole("region", { name: "Entries" })).not.toBeInTheDocument();
    });

    it.each([
      ["See all entries", [lunch]],
      ["Go to Income/Expense", []],
    ])("lead from the home page to all entries with %s", async (name, entries) => {
      mockCommands({
        get_overview: () => ({
          ...EMPTY_OVERVIEW,
          accounts: [WALLET],
          entries,
          recentlyAdded: entries,
        }),
      });
      render(<App />);

      await userEvent.click(await screen.findByRole("button", { name }));

      expect(screen.getByRole("main", { name: "Income/Expense" })).toHaveFocus();
      expect(screen.getByRole("region", { name: "Entries" })).toBeVisible();
    });

    it("gives each page a name for screen readers", async () => {
      mockCommands();
      render(<App />);

      expect(screen.getByRole("main", { name: "Home" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 1, name: "Home" })).toHaveClass("sr-only");

      await openIncomeExpense();
      expect(screen.getByRole("main", { name: "Income/Expense" })).toBeInTheDocument();
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Income/Expense");

      await openHome();
      expect(screen.getByRole("main", { name: "Home" })).toBeInTheDocument();
    });

    it("shows a new entry on the home page", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([], false, 0))
        .mockReturnValueOnce(overviewOf([lunch], false, -1_250));
      mockCommands({ get_overview: getOverview, create_entry: () => lunch });
      render(<App />);
      await openIncomeExpense();
      await logExpense("12.50");
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await openHome();

      expect(screen.getByText("-₱12.50")).toBeVisible();
      expect(screen.getByText("Lunch")).toBeVisible();
    });

    it("says on every page that it is loading", async () => {
      mockCommands({ get_overview: () => new Promise(() => {}) });
      render(<App />);

      expect(await screen.findByText("Loading your entries…")).toBeVisible();
      expect(screen.queryByText("Total Balance")).not.toBeInTheDocument();
      await openIncomeExpense();
      expect(screen.getByText("Loading your entries…")).toBeVisible();
      await openAccounts();
      expect(screen.getByText("Loading your accounts…")).toBeVisible();
      expect(screen.queryByText(/no accounts yet/i)).not.toBeInTheDocument();
    });

    it("shows a failure on every page, and trying again on one updates all", async () => {
      const getOverview = vi
        .fn()
        .mockRejectedValueOnce(STORAGE_ERROR)
        .mockReturnValueOnce(overviewOf([lunch]));
      mockCommands({ get_overview: getOverview });
      render(<App />);

      expect(await screen.findByRole("alert")).toHaveTextContent(STORAGE_ERROR.message);
      await openIncomeExpense();
      expect(screen.getByRole("alert")).toHaveTextContent(STORAGE_ERROR.message);
      await openAccounts();
      expect(screen.getByRole("alert")).toHaveTextContent(STORAGE_ERROR.message);
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));

      expect(await screen.findByRole("listitem")).toHaveTextContent("Wallet");
      await openHome();
      expect(screen.getByText("Lunch")).toBeVisible();
      expect(screen.getByText("-₱12.50")).toBeVisible();
      await openIncomeExpense();
      expect(screen.getByText("Lunch")).toBeVisible();
      expect(getOverview).toHaveBeenCalledTimes(2);
    });

    it("says on both pages that a change was saved when it cannot be shown", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([], false, 0))
        .mockRejectedValueOnce(STORAGE_ERROR);
      mockCommands({ get_overview: getOverview, create_entry: () => lunch });
      render(<App />);
      await openIncomeExpense();
      await logExpense("12.50");

      expect(await screen.findByRole("alert")).toHaveTextContent(/your change was saved/i);
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await openHome();

      expect(screen.getByRole("alert")).toHaveTextContent(/your change was saved/i);
      expect(screen.queryByText("₱0.00")).not.toBeInTheDocument();
    });
  });


  describe("adding an account", () => {
    function overviewWith(accounts: Account[]) {
      return { ...overviewOf([], false, 0), accounts };
    }

    async function addAccount(name: string) {
      await userEvent.click(await screen.findByRole("button", { name: "Add account" }));
      await userEvent.type(screen.getByRole("textbox", { name: "Name" }), name);
      await userEvent.click(screen.getByRole("radio", { name: "E-wallet" }));
      await userEvent.click(screen.getByRole("button", { name: "Save account" }));
    }

    it("opens the page with a name for screen readers, and focus at its start", async () => {
      mockCommands();
      render(<App />);

      await openAccounts();

      expect(screen.getByRole("main", { name: "Accounts" })).toHaveFocus();
      expect(screen.getByRole("heading", { level: 1, name: "Accounts" })).toHaveClass("sr-only");
      expect(screen.getByRole("button", { name: "Accounts" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      expect(screen.getByRole("region", { name: "Accounts" })).toBeVisible();
    });

    it("saves it, confirms it with its name, lists it, and returns to the button", async () => {
      const createAccount = vi.fn(() => GCASH);
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([]))
        .mockReturnValueOnce(overviewWith([GCASH]));
      mockCommands({ get_overview: getOverview, create_account: createAccount });
      render(<App />);
      await openAccounts();

      await addAccount("GCash");

      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(createAccount).toHaveBeenCalledExactlyOnceWith({
        input: { name: "GCash", accountType: "eWallet" },
      });
      expect(screen.getByRole("status")).toHaveTextContent("Successfully added GCash");
      expect(screen.getByRole("listitem")).toHaveTextContent("GCash");
      expect(screen.getByRole("button", { name: "Add account" })).toHaveFocus();
    });

    it("says that it was saved when it cannot be shown, and offers to try again", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([]))
        .mockRejectedValueOnce(STORAGE_ERROR)
        .mockReturnValueOnce(overviewWith([GCASH]));
      mockCommands({ get_overview: getOverview, create_account: () => GCASH });
      render(<App />);
      await openAccounts();

      await addAccount("GCash");

      expect(await screen.findByRole("alert")).toHaveTextContent(/your change was saved/i);
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.queryByText(/no accounts yet/i)).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByRole("listitem")).toHaveTextContent("GCash");
    });

    it("explains a taken name, keeps the values, and updates the accounts", async () => {
      const message = "You already have an account named GCash. Choose another name.";
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([]))
        .mockReturnValueOnce(overviewWith([GCASH]));
      mockCommands({
        get_overview: getOverview,
        create_account: () =>
          Promise.reject({ kind: "validation", fields: [{ field: "name", message }] }),
      });
      render(<App />);
      await openAccounts();

      await addAccount("gcash");

      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("gcash");
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      expect(await screen.findByRole("listitem")).toHaveTextContent("GCash");
    });
  });

  describe("the account of an entry", () => {
    function overviewWith(accounts: Account[], entries: Entry[] = []) {
      return { ...overviewOf(entries), accounts };
    }

    it("is needed first, and Go to Accounts leads to where one can be added", async () => {
      mockCommands({ get_overview: () => overviewWith([]) });
      render(<App />);
      await openIncomeExpense();
      expect(
        await screen.findByText("You need an account before you can log an entry."),
      ).toBeVisible();
      expect(screen.queryByRole("button", { name: "Log entry" })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Go to Accounts" }));

      expect(screen.getByRole("main", { name: "Accounts" })).toHaveFocus();
    });

    it("is saved with a new entry, and every page shows the new balances", async () => {
      const createEntry = vi.fn(() => ({ ...lunch, accountId: 2 }));
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([WALLET, GCASH]))
        .mockReturnValueOnce({
          ...overviewWith(
            [WALLET, { ...GCASH, balanceCentavos: 88_750 }],
            [{ ...lunch, accountId: 2 }],
          ),
          balanceCentavos: 108_750,
        });
      mockCommands({ get_overview: getOverview, create_entry: createEntry });
      render(<App />);
      await openIncomeExpense();
      await openNewEntry();
      await userEvent.selectOptions(
        screen.getByRole("combobox", { name: "Account" }),
        "GCash (₱900.00)",
      );

      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));

      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(createEntry).toHaveBeenCalledExactlyOnceWith({
        input: expect.objectContaining({ accountId: 2 }),
      });
      expect(entriesSection().getByRole("listitem")).toHaveTextContent("GCash");
      await openAccounts();
      expect(screen.getByText("₱887.50")).toBeVisible();
      await openHome();
      expect(screen.getByText("₱1,087.50")).toBeVisible();
    });

    it("can be changed", async () => {
      const updateEntry = vi.fn(() => ({ ...lunch, accountId: 2 }));
      mockCommands({
        get_overview: () => overviewWith([WALLET, GCASH], [lunch]),
        update_entry: updateEntry,
      });
      render(<App />);
      await openIncomeExpense();
      await userEvent.click(await screen.findByRole("button", { name: /^Edit / }));
      await userEvent.selectOptions(
        screen.getByRole("combobox", { name: "Account" }),
        "GCash (₱900.00)",
      );

      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(updateEntry).toHaveBeenCalledExactlyOnceWith({
        id: lunch.id,
        input: expect.objectContaining({ accountId: 2 }),
      });
    });

    it("leaves focus on the list when the balances could not be refreshed", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([WALLET]))
        .mockRejectedValueOnce(STORAGE_ERROR);
      mockCommands({ get_overview: getOverview, create_entry: () => lunch });
      render(<App />);
      await openIncomeExpense();

      await logExpense("12.50");

      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.queryByRole("button", { name: "Log entry" })).not.toBeInTheDocument();
      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();
    });

    it.each(["a new entry", "an edit"])(
      "is no longer chosen when it is gone, for %s, and everything else stays",
      async (kind) => {
        const refusal = {
          kind: "validation",
          fields: [{ field: "account", message: "Choose an account." }],
        };
        const inGcash = { ...lunch, accountId: 2 };
        const getOverview = vi
          .fn()
          .mockReturnValueOnce(overviewWith([WALLET, GCASH], [inGcash]))
          .mockReturnValueOnce(overviewWith([WALLET], []));
        mockCommands({
          get_overview: getOverview,
          create_entry: () => Promise.reject(refusal),
          update_entry: () => Promise.reject(refusal),
        });
        render(<App />);
        await openIncomeExpense();
        if (kind === "an edit") {
          await userEvent.click(await screen.findByRole("button", { name: /^Edit / }));
        } else {
          await openNewEntry();
          await userEvent.selectOptions(
            screen.getByRole("combobox", { name: "Account" }),
            "GCash (₱900.00)",
          );
        }
        const amount = screen.getByRole("textbox", { name: "Amount" });
        await userEvent.clear(amount);
        await userEvent.type(amount, "5");

        await userEvent.click(screen.getByRole("button", { name: /^Save / }));

        const account = screen.getByRole("combobox", { name: "Account" });
        await vi.waitFor(() => expect(account).toHaveDisplayValue("Choose an account"));
        expect(within(account).queryByText(/GCash/)).not.toBeInTheDocument();
        expect(account).toHaveAccessibleDescription("Choose an account.");
        expect(amount).toHaveValue("5");
      },
    );

    it("shows its new balance when it no longer has enough for the amount", async () => {
      const message =
        "This is more than the account has. Enter ₱50.00 or less, or choose another account.";
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([WALLET], []))
        .mockReturnValueOnce(overviewWith([{ ...WALLET, balanceCentavos: 5_000 }], []));
      mockCommands({
        get_overview: getOverview,
        create_entry: () =>
          Promise.reject({ kind: "validation", fields: [{ field: "balance", message }] }),
      });
      render(<App />);
      await openIncomeExpense();
      await openNewEntry();
      const amount = screen.getByRole("textbox", { name: "Amount" });
      await userEvent.type(amount, "100");

      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));

      await vi.waitFor(() =>
        expect(screen.getByRole("combobox", { name: "Account" })).toHaveDisplayValue(
          "Wallet (₱50.00)",
        ),
      );
      expect(amount).toHaveAccessibleDescription(message);
      expect(amount).toHaveValue("100");
    });
  });

  describe("the accounts on the home page", () => {
    const overviewWith = (accounts: Account[], entries: Entry[] = []) => ({
      ...overviewOf(entries),
      accounts,
    });
    const cards = () => within(screen.getByRole("list", { name: "Accounts" }));

    it.each([
      ["See more", [1, 2, 3, 4, 5].map((id) => ({ ...WALLET, id, name: `Account ${id}` }))],
      ["Go to Accounts", []],
    ])("leads to the Accounts page with %s", async (name, accounts) => {
      mockCommands({ get_overview: () => overviewWith(accounts) });
      render(<App />);

      await userEvent.click(await screen.findByRole("button", { name }));

      expect(screen.getByRole("main", { name: "Accounts" })).toHaveFocus();
      expect(screen.queryAllByRole("listitem")).toHaveLength(accounts.length);
    });

    describe("when a card is pressed", () => {
      const gcashRow = () => screen.getByRole("listitem", { name: "GCash, E-wallet, ₱900.00" });

      async function renderCards() {
        mockCommands({ get_overview: () => overviewWith([WALLET, GCASH, ...manyAccounts]) });
        render(<App />);
        return screen.findByRole("button", { name: "GCash, E-wallet, ₱900.00, go to account" });
      }

      const manyAccounts = [3, 4, 5].map((id) => ({ ...WALLET, id, name: `Account ${id}` }));

      it.each([
        ["the mouse", (card: HTMLElement) => userEvent.click(card)],
        ["Enter", async (card: HTMLElement) => {
          card.focus();
          await userEvent.keyboard("{Enter}");
        }],
        ["Space", async (card: HTMLElement) => {
          card.focus();
          await userEvent.keyboard(" ");
        }],
      ])("with %s, opens the Accounts page with focus on that account", async (_, press) => {
        await press(await renderCards());

        expect(screen.getByRole("main", { name: "Accounts" })).toBeVisible();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Accounts" })).toHaveAttribute(
          "aria-current",
          "page",
        );
        expect(gcashRow()).toHaveFocus();

        await userEvent.tab();
        expect(screen.getByRole("button", { name: "Edit GCash, E-wallet" })).toHaveFocus();
      });

      it("forgets the account when the page is opened in another way afterwards", async () => {
        const openAgain = [
          openAccounts,
          () => userEvent.click(screen.getByRole("button", { name: "See more" })),
        ];
        await userEvent.click(await renderCards());

        for (const open of openAgain) {
          await openHome();
          await open();

          expect(screen.getByRole("main", { name: "Accounts" })).toHaveFocus();
          expect(screen.queryByRole("listitem", { name: /GCash/ })).not.toBeInTheDocument();
        }
      });

      it("does not move focus back to the account when trying again after a failure", async () => {
        mockCommands({
          get_overview: vi
            .fn()
            .mockReturnValueOnce(overviewWith([WALLET, GCASH]))
            .mockRejectedValueOnce(STORAGE_ERROR)
            .mockReturnValueOnce(overviewWith([WALLET, GCASH])),
          update_account: () => GCASH,
        });
        render(<App />);
        await userEvent.click(await screen.findByRole("button", { name: /^GCash/ }));
        await userEvent.click(screen.getByRole("button", { name: "Edit GCash, E-wallet" }));
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

        await userEvent.click(await screen.findByRole("button", { name: "Try again" }));

        await screen.findByRole("listitem", { name: "GCash, E-wallet, ₱900.00" });
        expect(screen.getByRole("region", { name: "Accounts" })).toHaveFocus();
      });
    });

    it("shows the new balances after an entry is logged, edited, and deleted", async () => {
      const inWallet = (balanceCentavos: number, entries: Entry[]) =>
        overviewWith([{ ...WALLET, balanceCentavos }], entries);
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(inWallet(20_000, []))
          .mockReturnValueOnce(inWallet(18_750, [lunch]))
          .mockReturnValueOnce(inWallet(18_500, [{ ...lunch, amountCentavos: 1_500 }]))
          .mockReturnValueOnce(inWallet(20_000, [])),
        create_entry: () => lunch,
        update_entry: () => ({ ...lunch, amountCentavos: 1_500 }),
        delete_entry: () => null,
      });
      render(<App />);
      expect(await screen.findByText("₱200.00")).toBeVisible();
      const waitUntilClosed = () =>
        vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await openIncomeExpense();
      await logExpense("12.50");
      await waitUntilClosed();
      await openHome();
      expect(cards().getByText("₱187.50")).toBeVisible();

      await openIncomeExpense();
      await userEvent.click(screen.getByRole("button", { name: /^Edit / }));
      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
      await waitUntilClosed();
      await openHome();
      expect(cards().getByText("₱185.00")).toBeVisible();

      await openIncomeExpense();
      await userEvent.click(screen.getByRole("button", { name: /^Delete / }));
      await userEvent.click(screen.getByRole("button", { name: "Delete entry" }));
      await waitUntilClosed();
      await openHome();
      expect(cards().getByText("₱200.00")).toBeVisible();
    });
  });

  describe("transfers", () => {
    const topUp: Transfer = {
      id: 9,
      entryType: "transfer",
      amountCentavos: 10_000,
      category: null,
      accountId: 2,
      toAccountId: 1,
      loanId: null,
      note: null,
      occurredAt: "2026-12-23T18:30",
    };
    /** With both accounts, where the transfers in `entries` have changed the balances. */
    function overviewWith(entries: Transfer[]) {
      const moved = entries.reduce((sum, { amountCentavos }) => sum + amountCentavos, 0);
      return {
        ...EMPTY_OVERVIEW,
        accounts: [
          { ...WALLET, balanceCentavos: 20_000 + moved },
          { ...GCASH, balanceCentavos: 90_000 - moved },
        ],
        entries,
        hasMore: false,
        recentlyAdded: entries,
        balanceCentavos: 110_000,
      };
    }
    const waitUntilClosed = () =>
      vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    async function fillInTransfer() {
      await openNewEntry();
      await userEvent.click(screen.getByRole("radio", { name: "Transfer" }));
      await userEvent.type(screen.getByRole("textbox", { name: "Amount" }), "100");
      await userEvent.selectOptions(
        screen.getByRole("combobox", { name: "From" }),
        "GCash (₱900.00)",
      );
      await userEvent.selectOptions(
        screen.getByRole("combobox", { name: "To" }),
        "Wallet (₱200.00)",
      );
    }

    async function expectOnEveryPage(wallet: string, gcash: string, rows: number) {
      expect(entriesSection().queryAllByRole("listitem")).toHaveLength(rows);
      await openAccounts();
      expect(screen.getByText(wallet)).toBeVisible();
      expect(screen.getByText(gcash)).toBeVisible();
      await openHome();
      expect(screen.getByText(wallet)).toBeVisible();
      expect(screen.getByText(gcash)).toBeVisible();
      expect(screen.getByText("₱1,100.00")).toBeVisible();
      expect(
        within(screen.getByRole("region", { name: "Recently added" })).queryAllByRole("listitem"),
      ).toHaveLength(rows);
      await openIncomeExpense();
    }

    it("are logged, edited, and deleted, which every page shows", async () => {
      const edited = { ...topUp, amountCentavos: 5_000 };
      const createEntry = vi.fn(() => topUp);
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(overviewWith([]))
          .mockReturnValueOnce(overviewWith([topUp]))
          .mockReturnValueOnce(overviewWith([edited]))
          .mockReturnValueOnce(overviewWith([])),
        create_entry: createEntry,
        update_entry: () => edited,
        delete_entry: () => null,
      });
      render(<App />);
      await openIncomeExpense();

      await fillInTransfer();
      await userEvent.click(screen.getByRole("button", { name: "Save transfer" }));
      await waitUntilClosed();
      expect(createEntry).toHaveBeenCalledExactlyOnceWith({
        input: expect.objectContaining({ entryType: "transfer", accountId: 2, toAccountId: 1 }),
      });
      expect(screen.getByRole("status")).toHaveTextContent(
        /Successfully logged\s*Transfer ₱100\.00\s*GCash → Wallet/,
      );
      await expectOnEveryPage("₱300.00", "₱800.00", 1);

      await userEvent.click(screen.getByRole("button", { name: /^Edit Transfer/ }));
      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
      await waitUntilClosed();
      expect(screen.getByRole("status")).toHaveTextContent(
        /Successfully updated\s*Transfer ₱50\.00/,
      );
      await expectOnEveryPage("₱250.00", "₱850.00", 1);

      await userEvent.click(screen.getByRole("button", { name: /^Delete Transfer/ }));
      await userEvent.click(screen.getByRole("button", { name: "Delete transfer" }));
      await waitUntilClosed();
      expect(screen.getByRole("status")).toHaveTextContent(
        /Successfully deleted\s*Transfer ₱50\.00\s*GCash → Wallet/,
      );
      await expectOnEveryPage("₱200.00", "₱900.00", 0);
    });

    it("that are already gone are explained, and no longer listed", async () => {
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(overviewWith([topUp]))
          .mockReturnValueOnce(overviewWith([])),
        delete_entry: () =>
          Promise.reject({ kind: "notFound", message: "This no longer exists." }),
      });
      render(<App />);
      await openIncomeExpense();

      await userEvent.click(await screen.findByRole("button", { name: /^Delete Transfer/ }));
      await userEvent.click(screen.getByRole("button", { name: "Delete transfer" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Not deleted. This no longer exists.",
      );
      expect(await screen.findByText(/log your first entry/i)).toBeVisible();
    });

    it("that cannot be stored are explained, with every value kept", async () => {
      mockCommands({
        get_overview: () => overviewWith([]),
        create_entry: () => Promise.reject(STORAGE_ERROR),
      });
      render(<App />);
      await openIncomeExpense();
      await fillInTransfer();

      await userEvent.click(screen.getByRole("button", { name: "Save transfer" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        `Not saved. ${STORAGE_ERROR.message}`,
      );
      expect(screen.getByRole("radio", { name: "Transfer" })).toBeChecked();
      expect(screen.getByRole("combobox", { name: "From" })).toHaveDisplayValue("GCash (₱900.00)");
      expect(screen.getByRole("combobox", { name: "To" })).toHaveDisplayValue("Wallet (₱200.00)");
      expect(screen.getByRole("textbox", { name: "Amount" })).toHaveValue("100");
    });

    it.each([
      ["From", "account", WALLET, "To"],
      ["To", "toAccount", GCASH, "From"],
    ] as const)("clear only %s when its account is gone", async (cleared, field, left, kept) => {
      const message = "Choose another account.";
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(overviewWith([]))
          .mockReturnValueOnce({ ...overviewWith([]), accounts: [left] }),
        create_entry: () => Promise.reject({ kind: "validation", fields: [{ field, message }] }),
      });
      render(<App />);
      await openIncomeExpense();
      await fillInTransfer();

      await userEvent.click(screen.getByRole("button", { name: "Save transfer" }));

      const clearedField = screen.getByRole("combobox", { name: cleared });
      await vi.waitFor(() => expect(clearedField).toHaveDisplayValue("Choose an account"));
      expect(clearedField).toHaveAccessibleDescription(message);
      expect(screen.getByRole("combobox", { name: kept })).toHaveDisplayValue(
        new RegExp(left.name),
      );
      expect(screen.getByRole("textbox", { name: "Amount" })).toHaveValue("100");
    });
  });

  describe("balance adjustments", () => {
    const adjusted = { ...WALLET, balanceCentavos: 35_000 };
    const restored = { ...WALLET, balanceCentavos: 50_000 };
    const overviewWith = (account: Account, entries: Entry[]) => ({
      ...overviewOf(entries, false, account.balanceCentavos),
      accounts: [account],
    });
    const openQuestion = async () => {
      await userEvent.click(
        await screen.findByRole("button", { name: /^Delete Balance adjustment of -₱150\.00/ }),
      );
      return within(screen.getByRole("dialog", { name: "Delete this balance adjustment?" }));
    };

    it("are deleted after a question, which every page shows", async () => {
      const deleteEntry = vi.fn(() => null);
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(overviewWith(adjusted, [ADJUSTMENT]))
          .mockReturnValueOnce(overviewWith(restored, [])),
        delete_entry: deleteEntry,
      });
      render(<App />);
      const recent = await screen.findByRole("region", { name: "Recently added" });
      expect(await within(recent).findByText("Balance adjustment")).toBeVisible();
      await openIncomeExpense();
      const question = await openQuestion();
      expect(deleteEntry).not.toHaveBeenCalled();

      await userEvent.click(question.getByRole("button", { name: "Delete balance adjustment" }));

      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(deleteEntry).toHaveBeenCalledExactlyOnceWith({ id: ADJUSTMENT.id });
      expect(screen.getByRole("status")).toHaveTextContent(
        /Successfully deleted\s*Balance adjustment -₱150\.00\s*Wallet/,
      );
      expect(entriesSection().queryByRole("listitem")).not.toBeInTheDocument();
      await openAccounts();
      expect(screen.getByRole("listitem")).toHaveTextContent(/Wallet.*₱500\.00/);
      await openHome();
      expect(screen.getByRole("region", { name: "Total Balance" })).toHaveTextContent("₱500.00");
      // The notification that is still shown names it too
      expect(
        within(screen.getByRole("region", { name: "Recently added" })).queryByRole("listitem"),
      ).not.toBeInTheDocument();
    });

    it("that are already gone are explained, and no longer listed", async () => {
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(overviewWith(adjusted, [ADJUSTMENT]))
          .mockReturnValueOnce(overviewWith(restored, [])),
        delete_entry: () =>
          Promise.reject({ kind: "notFound", message: "This no longer exists." }),
      });
      render(<App />);
      await openIncomeExpense();
      const question = await openQuestion();

      await userEvent.click(question.getByRole("button", { name: "Delete balance adjustment" }));

      expect(await question.findByRole("alert")).toHaveTextContent(
        "Not deleted. This no longer exists.",
      );
      expect(await screen.findByText(/log your first entry/i)).toBeInTheDocument();
    });

    it("keep their account from being deleted, which is explained instead", async () => {
      const inUseMessage = "Wallet is used by 1 balance adjustment. Delete it first.";
      mockCommands({
        get_overview: () => overviewWith({ ...adjusted, inUseMessage }, [ADJUSTMENT]),
      });
      render(<App />);
      await openAccounts();

      await userEvent.click(await screen.findByRole("button", { name: "Delete Wallet, Cash" }));

      expect(
        screen.getByRole("dialog", { name: "This account cannot be deleted." }),
      ).toHaveTextContent(inUseMessage);
      expect(screen.queryByRole("button", { name: "Delete account" })).not.toBeInTheDocument();
    });
  });

  describe("correcting an account", () => {
    const IN_USE_MESSAGE =
      "Wallet is used by 1 entry. Move them to another account or delete them first.";
    const usedWallet = { ...WALLET, inUseMessage: IN_USE_MESSAGE };
    const overviewWith = (accounts: Account[], entries: Entry[] = []) => ({
      ...overviewOf(entries),
      accounts,
    });
    const waitUntilClosed = () =>
      vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    async function openDialogWith(action: "Edit" | "Delete", name: string) {
      await userEvent.click(
        await screen.findByRole("button", { name: new RegExp(`^${action} ${name}, `) }),
      );
      return within(screen.getByRole("dialog"));
    }

    it("saves an edit, confirms it with the new name, and shows it on every page", async () => {
      const maya: Account = { ...usedWallet, name: "Maya", accountType: "bank" };
      const updateAccount = vi.fn(() => maya);
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(overviewWith([usedWallet], [lunch]))
          .mockReturnValueOnce(overviewWith([maya], [lunch])),
        update_account: updateAccount,
      });
      render(<App />);
      await openAccounts();
      const form = await openDialogWith("Edit", "Wallet");
      const name = form.getByRole("textbox", { name: "Name" });
      await userEvent.clear(name);
      await userEvent.type(name, "Maya");
      await userEvent.click(form.getByRole("radio", { name: "Bank" }));

      await userEvent.click(form.getByRole("button", { name: "Save changes" }));

      await waitUntilClosed();
      expect(updateAccount).toHaveBeenCalledExactlyOnceWith({
        id: 1,
        input: {
          name: "Maya",
          accountType: "bank",
          balance: "200.00",
          shownBalanceCentavos: 20_000,
        },
      });
      // The balance did not change, so it is not mentioned
      expect(screen.getByRole("status")).toHaveTextContent(/^Successfully updated Maya$/);
      expect(screen.getByRole("listitem")).toHaveTextContent(/Maya.*Bank/);
      expect(screen.getByRole("button", { name: "Edit Maya, Bank" })).toHaveFocus();
      await openIncomeExpense();
      expect(entriesSection().getByRole("listitem")).toHaveTextContent("Maya");
      await openHome();
      for (const list of [
        screen.getByRole("list", { name: "Accounts" }),
        screen.getByRole("region", { name: "Recently added" }),
      ]) {
        expect(within(list).getByRole("listitem")).toHaveTextContent("Maya");
      }
    });

    it("saves a balance, confirms it, and shows it and the new total on every page", async () => {
      const changed: Account = { ...WALLET, balanceCentavos: 35_000 };
      const updateAccount = vi.fn(() => changed);
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce({ ...overviewWith([WALLET, GCASH]), balanceCentavos: 110_000 })
          .mockReturnValueOnce({ ...overviewWith([changed, GCASH]), balanceCentavos: 125_000 }),
        update_account: updateAccount,
      });
      render(<App />);
      await openAccounts();
      const form = await openDialogWith("Edit", "Wallet");
      const balance = form.getByRole("textbox", { name: "Balance" });
      await userEvent.clear(balance);
      await userEvent.type(balance, "350{Enter}");

      await waitUntilClosed();
      expect(updateAccount).toHaveBeenCalledExactlyOnceWith({
        id: 1,
        input: { name: "Wallet", accountType: "cash", balance: "350", shownBalanceCentavos: 20_000 },
      });
      const status = screen.getByRole("status");
      expect(status).toHaveTextContent("Successfully updated Wallet ₱350.00");
      expect(within(status).getByText("₱350.00")).not.toHaveClass("text-income");
      expect(within(status).getByText("₱350.00")).not.toHaveClass("text-danger");
      expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(/Wallet.*₱350\.00/);
      expect(screen.getAllByRole("listitem")[1]).toHaveTextContent(/GCash.*₱900\.00/);
      await openHome();
      expect(screen.getByRole("region", { name: "Total Balance" })).toHaveTextContent("₱1,250.00");
      expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(/Wallet.*₱350\.00/);
    });

    it("mentions the balance when another window has changed it", async () => {
      const renamed: Account = { ...WALLET, name: "Purse", balanceCentavos: 5_000 };
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(overviewWith([WALLET]))
          .mockReturnValueOnce(overviewWith([renamed])),
        update_account: () => renamed,
      });
      render(<App />);
      await openAccounts();
      const form = await openDialogWith("Edit", "Wallet");

      await userEvent.click(form.getByRole("button", { name: "Save changes" }));

      await waitUntilClosed();
      expect(screen.getByRole("status")).toHaveTextContent("Successfully updated Purse ₱50.00");
    });

    it("keeps every value and moves to the balance when that is refused", async () => {
      const message = "The balance cannot be negative. Enter ₱0.00 or more.";
      mockCommands({
        get_overview: () => overviewWith([WALLET]),
        update_account: () =>
          Promise.reject({ kind: "validation", fields: [{ field: "accountBalance", message }] }),
      });
      render(<App />);
      await openAccounts();
      const form = await openDialogWith("Edit", "Wallet");
      const name = form.getByRole("textbox", { name: "Name" });
      const balance = form.getByRole("textbox", { name: "Balance" });
      await userEvent.type(name, "!");
      await userEvent.clear(balance);
      await userEvent.type(balance, "-50");

      await userEvent.click(form.getByRole("button", { name: "Save changes" }));

      expect(await form.findByText(message)).toBeVisible();
      expect(balance).toHaveFocus();
      expect(balance).toHaveValue("-50");
      expect(name).toHaveValue("Wallet!");
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
    });

    it("deletes an account, confirms it with its name, and moves to the panel", async () => {
      const deleteAccount = vi.fn(() => null);
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(overviewWith([WALLET, GCASH]))
          .mockReturnValueOnce(overviewWith([WALLET]))
          .mockReturnValueOnce(overviewWith([])),
        delete_account: deleteAccount,
      });
      render(<App />);
      await openAccounts();

      const question = await openDialogWith("Delete", "GCash");
      await userEvent.click(question.getByRole("button", { name: "Delete account" }));
      await waitUntilClosed();
      expect(deleteAccount).toHaveBeenLastCalledWith({ id: 2 });
      expect(screen.getByRole("status")).toHaveTextContent("Successfully deleted GCash");
      expect(screen.getAllByRole("listitem")).toHaveLength(1);
      expect(screen.getByRole("region", { name: "Accounts" })).toHaveFocus();

      const lastQuestion = await openDialogWith("Delete", "Wallet");
      await userEvent.click(lastQuestion.getByRole("button", { name: "Delete account" }));
      await waitUntilClosed();
      expect(screen.getByText(/You have no accounts yet/)).toBeVisible();
      expect(screen.getByRole("region", { name: "Accounts" })).toHaveFocus();
    });

    it("only explains why an account in use cannot be deleted", async () => {
      const deleteAccount = vi.fn();
      mockCommands({
        get_overview: () => overviewWith([usedWallet], [lunch]),
        delete_account: deleteAccount,
      });
      render(<App />);
      await openAccounts();

      const explanation = await openDialogWith("Delete", "Wallet");
      expect(explanation.getByText(IN_USE_MESSAGE)).toBeVisible();
      await userEvent.click(explanation.getByRole("button", { name: "Close" }));

      await waitUntilClosed();
      expect(deleteAccount).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Delete Wallet, Cash" })).toHaveFocus();
    });

    it.each(["Edit", "Delete"] as const)(
      "explains that an account is already gone, and no longer lists it: %s",
      async (action) => {
        const notFound = () =>
          Promise.reject({ kind: "notFound", message: "This account no longer exists." });
        mockCommands({
          get_overview: vi
            .fn()
            .mockReturnValueOnce(overviewWith([WALLET]))
            .mockReturnValueOnce(overviewWith([])),
          update_account: notFound,
          delete_account: notFound,
        });
        render(<App />);
        await openAccounts();
        const dialog = await openDialogWith(action, "Wallet");

        await userEvent.click(
          dialog.getByRole("button", {
            name: action === "Edit" ? "Save changes" : "Delete account",
          }),
        );

        expect(await dialog.findByRole("alert")).toHaveTextContent(
          "This account no longer exists.",
        );
        expect(await screen.findByText(/You have no accounts yet/)).toBeInTheDocument();
      },
    );

    it("explains a deletion refused because the account is now used, and updates it", async () => {
      mockCommands({
        get_overview: vi
          .fn()
          .mockReturnValueOnce(overviewWith([WALLET]))
          .mockReturnValueOnce(overviewWith([{ ...usedWallet, balanceCentavos: 18_750 }], [lunch])),
        delete_account: () => Promise.reject({ kind: "inUse", message: IN_USE_MESSAGE }),
      });
      render(<App />);
      await openAccounts();
      const question = await openDialogWith("Delete", "Wallet");

      await userEvent.click(question.getByRole("button", { name: "Delete account" }));

      expect(await question.findByRole("alert")).toHaveTextContent(
        `Not deleted. ${IN_USE_MESSAGE}`,
      );
      expect(await screen.findByText("₱187.50")).toBeInTheDocument();
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      // Trying again explains it from the start
      await userEvent.click(question.getByRole("button", { name: "Keep account" }));
      const explanation = await openDialogWith("Delete", "Wallet");
      expect(explanation.getByRole("button", { name: "Close" })).toBeVisible();
    });
  });

  describe("budgets", () => {
    const TRIP: Budget = { ...DECEMBER, id: 2, name: "Christmas trip" };

    function overviewWith(...budgets: Budget[]) {
      return { ...overviewOf([]), budgets };
    }

    async function saveNewBudget() {
      await userEvent.click(await screen.findByRole("button", { name: "Add budget" }));
      const form = within(screen.getByRole("dialog", { name: "New budget" }));
      await userEvent.type(form.getByRole("textbox", { name: "Name" }), "Christmas trip");
      await userEvent.type(form.getByRole("textbox", { name: "Expected income" }), "20000");
      await userEvent.selectOptions(form.getByRole("combobox", { name: "Category" }), "Food");
      await userEvent.type(form.getByRole("textbox", { name: "Amount" }), "6000");
      await userEvent.click(form.getByRole("button", { name: "Save budget" }));
      return form;
    }

    it("have a page with a name for screen readers, and focus at its start", async () => {
      mockCommands();
      render(<App />);

      await openBudgets();

      expect(screen.getByRole("main", { name: "Budget" })).toHaveFocus();
      expect(screen.getByRole("heading", { level: 1, name: "Budget" })).toHaveClass("sr-only");
      expect(screen.getByRole("button", { name: "Budget" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    });

    it("are saved, confirmed with their name, and listed with their categories", async () => {
      const createBudget = vi.fn(() => TRIP);
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith(DECEMBER))
        .mockReturnValueOnce(overviewWith(DECEMBER, TRIP));
      mockCommands({ get_overview: getOverview, create_budget: createBudget });
      render(<App />);
      await openBudgets();

      await saveNewBudget();

      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(createBudget).toHaveBeenCalledExactlyOnceWith({
        input: {
          name: "Christmas trip",
          startDate: "2026-12-24",
          endDate: "2027-01-23",
          expectedIncome: "20,000",
          plannedExpenses: [{ category: "food", amount: "6,000" }],
        },
      });
      const status = screen.getByRole("status");
      expect(status).toHaveTextContent("Successfully added Christmas trip");
      expect(within(status).getByText("Christmas trip")).not.toHaveClass("text-income");
      expect(screen.getByRole("button", { name: "Hide categories, Christmas trip" })).toBeVisible();
      expect(screen.getByRole("button", { name: "Hide categories, December" })).toBeVisible();
      expect(screen.getByRole("button", { name: "Add budget" })).toHaveFocus();
    });

    it("keep every value in the form when they are refused", async () => {
      mockCommands({
        create_budget: () =>
          Promise.reject({
            kind: "validation",
            fields: [{ field: "plannedAmount", index: 0, message: "Enter an amount." }],
          }),
      });
      render(<App />);
      await openBudgets();

      const form = await saveNewBudget();

      expect(await form.findByRole("alert")).toHaveTextContent("Enter an amount.");
      expect(form.getByRole("textbox", { name: "Amount" })).toHaveFocus();
      expect(form.getByRole("textbox", { name: "Amount" })).toHaveValue("6,000");
      expect(form.getByRole("textbox", { name: "Name" })).toHaveValue("Christmas trip");
      expect(form.getByRole("textbox", { name: "Expected income" })).toHaveValue("20,000");
      expect(form.getByRole("combobox", { name: "Category" })).toHaveValue("food");
      expect(screen.queryByText(/Successfully/)).not.toBeInTheDocument();
    });

    it.each([
      ["logging", "Log entry", "Save expense", "create_entry"],
      ["editing", /^Edit Expense/, "Save changes", "update_entry"],
      ["deleting", /^Delete Expense/, "Delete entry", "delete_entry"],
    ])("have the new amounts after %s an entry", async (_, open, confirm, command) => {
      const changed: Budget = { ...DECEMBER, spentCentavos: 800_000, remainingCentavos: 1_200_000 };
      const getOverview = vi
        .fn()
        .mockReturnValueOnce({ ...overviewWith(DECEMBER), entries: [lunch] })
        .mockReturnValueOnce({ ...overviewWith(changed), entries: [lunch] });
      mockCommands({ get_overview: getOverview, [command]: () => lunch });
      render(<App />);
      await openIncomeExpense();
      await userEvent.click(await screen.findByRole("button", { name: open }));
      await userEvent.click(screen.getByRole("button", { name: confirm }));
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await openBudgets();

      expect(screen.getByText("₱12,000.00")).toBeVisible();
      expect(screen.getByText("₱8,000.00 of ₱20,000.00 spent")).toBeVisible();
    });

    it.each([
      ["See all budgets", [DECEMBER]],
      ["Go to Budget", []],
    ])("open from the home page with %s, with focus on their page", async (name, budgets) => {
      mockCommands({ get_overview: () => overviewWith(...budgets) });
      render(<App />);

      await userEvent.click(await screen.findByRole("button", { name }));

      expect(screen.getByRole("main", { name: "Budget" })).toHaveFocus();
      expect(screen.getByRole("region", { name: "Budgets" })).toBeVisible();
    });

    it("are up to date on the home page after each change of an entry", async () => {
      const amounts = [1_280_000, 1_200_000, 1_100_000, 1_300_000];
      const getOverview = vi.fn();
      for (const remainingCentavos of amounts) {
        getOverview.mockReturnValueOnce({
          ...overviewWith({ ...DECEMBER, remainingCentavos }),
          entries: [lunch],
        });
      }
      mockCommands({
        get_overview: getOverview,
        create_entry: () => lunch,
        update_entry: () => lunch,
        delete_entry: () => null,
      });
      render(<App />);
      const readRemaining = () =>
        within(screen.getByRole("region", { name: "Budget" })).getByText("Remaining")
          .nextElementSibling?.textContent;
      await screen.findByRole("region", { name: "Budget" });
      expect(readRemaining()).toBe("₱12,800.00");

      for (const [change, expected] of [
        [() => logExpense("10"), "₱12,000.00"],
        [() => confirmChange(/^Edit Expense/, "Save changes"), "₱11,000.00"],
        [() => confirmChange(/^Delete Expense/, "Delete entry"), "₱13,000.00"],
      ] as const) {
        await openIncomeExpense();
        await change();
        await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        await openHome();
        expect(readRemaining()).toBe(expected);
      }
    });

    async function confirmChange(open: RegExp, confirm: string) {
      await userEvent.click(screen.getByRole("button", { name: open }));
      await userEvent.click(screen.getByRole("button", { name: confirm }));
    }

    describe("that are saved", () => {
      const EDIT = "Edit December, Dec 1 – Dec 31, 2026";
      const COPY = "Copy December, Dec 1 – Dec 31, 2026";
      const DELETE = "Delete December, Dec 1 – Dec 31, 2026";

      async function openSavedBudgets(handlers: Parameters<typeof mockCommands>[0]) {
        mockCommands(handlers);
        render(<App />);
        await openBudgets();
        await screen.findByRole("heading", { level: 3, name: "December" });
      }
      const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
      const waitUntilClosed = () =>
        vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      it("can be edited, which both pages then show", async () => {
        const edited: Budget = { ...DECEMBER, name: "Holidays", remainingCentavos: 100 };
        const updateBudget = vi.fn((_: Record<string, unknown>) => edited);
        const getOverview = vi
          .fn()
          .mockReturnValueOnce(overviewWith(DECEMBER))
          .mockReturnValue(overviewWith(edited));
        await openSavedBudgets({ get_overview: getOverview, update_budget: updateBudget });

        await press(EDIT);
        const name = screen.getByRole("textbox", { name: "Name" });
        await userEvent.clear(name);
        await userEvent.type(name, "Holidays");
        await press("Save changes");
        await waitUntilClosed();

        expect(updateBudget).toHaveBeenCalledOnce();
        expect(updateBudget.mock.lastCall?.[0]).toMatchObject({
          id: DECEMBER.id,
          input: { name: "Holidays", startDate: "2026-12-01" },
        });
        expect(screen.getByRole("status")).toHaveTextContent("Successfully updated Holidays");
        expect(screen.getByRole("button", { name: /^Edit Holidays/ })).toHaveFocus();
        await openHome();
        expect(screen.getByRole("heading", { level: 3, name: "Holidays" })).toBeVisible();
        expect(screen.getByText("₱1.00")).toBeVisible();
      });

      it("can be copied, which adds a budget that shows its categories", async () => {
        const createBudget = vi.fn((_: Record<string, unknown>) => ({ ...TRIP, name: "Copy" }));
        const getOverview = vi
          .fn()
          .mockReturnValueOnce(overviewWith(DECEMBER))
          .mockReturnValue(overviewWith(DECEMBER, { ...TRIP, name: "Copy" }));
        await openSavedBudgets({ get_overview: getOverview, create_budget: createBudget });

        await press(COPY);
        expect(screen.getByRole("dialog", { name: "New budget" })).toBeVisible();
        await press("Save budget");
        await waitUntilClosed();

        expect(createBudget.mock.lastCall?.[0]).toMatchObject({
          input: { name: "December", startDate: "2027-01-01", endDate: "2027-01-31" },
        });
        expect(screen.getByRole("status")).toHaveTextContent("Successfully added Copy");
        expect(screen.getByRole("button", { name: "Hide categories, Copy" })).toBeVisible();
        expect(screen.getByRole("button", { name: COPY })).toHaveFocus();
      });

      it("can be deleted, and focus then goes to the list", async () => {
        const deleteBudget = vi.fn(() => null);
        const getOverview = vi
          .fn()
          .mockReturnValueOnce(overviewWith(DECEMBER, TRIP))
          .mockReturnValue(overviewWith(TRIP));
        await openSavedBudgets({ get_overview: getOverview, delete_budget: deleteBudget });

        await press(DELETE);
        await press("Delete budget");
        await waitUntilClosed();

        expect(deleteBudget).toHaveBeenCalledExactlyOnceWith({ id: DECEMBER.id });
        expect(screen.getByRole("status")).toHaveTextContent("Successfully deleted December");
        expect(screen.getByRole("region", { name: "Budgets" })).toHaveFocus();
        expect(
          screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent),
        ).toEqual(["Christmas trip"]);
        await openHome();
        expect(screen.getByRole("heading", { level: 3, name: "Christmas trip" })).toBeVisible();
      });

      it.each([
        ["update_budget", EDIT, "Save changes"],
        ["delete_budget", DELETE, "Delete budget"],
      ])("say so when they are gone, and the list is updated (%s)", async (command, open, confirm) => {
        const getOverview = vi
          .fn()
          .mockReturnValueOnce(overviewWith(DECEMBER, TRIP))
          .mockReturnValue(overviewWith(TRIP));
        const gone = { kind: "notFound", message: "This budget no longer exists." };
        await openSavedBudgets({
          get_overview: getOverview,
          [command]: () => Promise.reject(gone),
        });

        await press(open);
        await press(confirm);

        expect(await screen.findByRole("alert")).toHaveTextContent(gone.message);
        await vi.waitFor(() =>
          expect(screen.queryByRole("heading", { level: 3, name: "December" })).toBeNull(),
        );
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(screen.queryByText(/Successfully/)).not.toBeInTheDocument();
      });
    });

    describe("on a new day", () => {
      const NEXT_DAY = {
        ...overviewWith({ ...DECEMBER, daysLeft: 7 }),
        today: "2026-12-25",
        budgetPresets: EMPTY_OVERVIEW.budgetPresets.map((preset) =>
          preset.key === "month"
            ? { ...preset, startDate: "2026-12-25", endDate: "2027-01-24" }
            : preset,
        ),
      };
      const startNextDay = () => vi.setSystemTime(new Date("2026-12-25T00:01"));

      it("are read again when a page is opened", async () => {
        const getOverview = vi
          .fn()
          .mockReturnValueOnce(overviewWith(DECEMBER))
          .mockReturnValue(NEXT_DAY);
        mockCommands({ get_overview: getOverview });
        render(<App />);
        await openBudgets();
        expect(await screen.findByText("8 days left")).toBeVisible();
        await openHome();
        expect(getOverview).toHaveBeenCalledTimes(1);

        startNextDay();
        await openBudgets();
        expect(await screen.findByText("7 days left")).toBeVisible();
        await openHome();
        await openBudgets();

        expect(getOverview).toHaveBeenCalledTimes(2);
      });

      it("are read again before the form opens, which then has the new presets", async () => {
        const getOverview = vi
          .fn()
          .mockReturnValueOnce(overviewWith(DECEMBER))
          .mockReturnValue(NEXT_DAY);
        mockCommands({ get_overview: getOverview });
        render(<App />);
        await openBudgets();
        const addButton = await screen.findByRole("button", { name: "Add budget" });

        startNextDay();
        await userEvent.click(addButton);

        const form = within(await screen.findByRole("dialog", { name: "New budget" }));
        expect(form.getByRole("combobox", { name: "Date range" })).toHaveDisplayValue("1 month");
        expect(form.getByText(/^Dec 25, 2026 – Jan 24, 2027/)).toBeVisible();
        expect(getOverview).toHaveBeenCalledTimes(2);
      });

      it("do not open the form when they cannot be read", async () => {
        const getOverview = vi
          .fn()
          .mockReturnValueOnce(overviewWith(DECEMBER))
          .mockRejectedValueOnce(STORAGE_ERROR)
          .mockReturnValue(NEXT_DAY);
        mockCommands({ get_overview: getOverview });
        render(<App />);
        await openBudgets();
        const addButton = await screen.findByRole("button", { name: "Add budget" });

        startNextDay();
        await userEvent.click(addButton);

        expect(await screen.findByRole("alert")).toHaveTextContent(STORAGE_ERROR.message);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByText("7 days left")).toBeVisible();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });

      it("change nothing in a form that is already open", async () => {
        const getOverview = vi.fn(() => overviewWith(DECEMBER));
        mockCommands({ get_overview: getOverview });
        render(<App />);
        await openBudgets();
        await userEvent.click(await screen.findByRole("button", { name: "Add budget" }));

        startNextDay();
        const form = within(screen.getByRole("dialog", { name: "New budget" }));
        await userEvent.type(form.getByRole("textbox", { name: "Name" }), "Late");
        const dateRange = form.getByRole("combobox", { name: "Date range" });
        await userEvent.selectOptions(dateRange, "1 week");
        await userEvent.selectOptions(dateRange, "1 month");

        expect(form.getByText(/^Dec 24, 2026 – Jan 23, 2027/)).toBeVisible();
        expect(getOverview).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("loans", () => {
    function overviewWith(
      loans: Loan[],
      { accounts = [WALLET], entries = [] }: { accounts?: Account[]; entries?: Entry[] } = {},
    ) {
      const balanceCentavos = accounts.reduce((sum, account) => sum + account.balanceCentavos, 0);
      return { ...overviewOf(entries, false, balanceCentavos), accounts, loans };
    }

    const isClosed = () =>
      vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    async function openLoanForm() {
      await userEvent.click(await screen.findByRole("button", { name: "Add loan" }));
      return within(await screen.findByRole("dialog", { name: "New loan" }));
    }

    async function openPaymentForm({ name }: Loan, title = "Record payment") {
      await userEvent.click(
        await screen.findByRole("button", { name: new RegExp(`^${title}, ${name}`) }),
      );
      return within(await screen.findByRole("dialog", { name: title }));
    }

    async function addInstallmentLoan() {
      const form = await openLoanForm();
      await userEvent.type(form.getByRole("textbox", { name: "Store or lender" }), "Home Credit");
      await userEvent.type(form.getByRole("textbox", { name: "Bill" }), "1500");
      await userEvent.type(form.getByRole("textbox", { name: "Total payments" }), "12");
      await userEvent.type(form.getByLabelText(/^Next payment due/), "2027-01-15");
      await userEvent.click(form.getByRole("button", { name: "Save loan" }));
      return form;
    }

    it("have a page with a name for screen readers, and focus at its start", async () => {
      mockCommands();
      render(<App />);

      await openLoans();

      expect(screen.getByRole("main", { name: "Loans" })).toHaveFocus();
      expect(screen.getByRole("button", { name: "Loans" })).toHaveAttribute("aria-current", "page");
    });

    it("are saved, confirmed with only their name, and listed", async () => {
      const createLoan = vi.fn(() => HOME_CREDIT);
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([]))
        .mockReturnValueOnce(overviewWith([HOME_CREDIT]));
      mockCommands({ get_overview: getOverview, create_loan: createLoan });
      render(<App />);
      await openLoans();

      await addInstallmentLoan();

      await isClosed();
      expect(createLoan).toHaveBeenCalledExactlyOnceWith({
        input: {
          kind: "installment",
          name: "Home Credit",
          amount: "1,500",
          accountId: null,
          date: "",
          isScheduled: false,
          paymentCount: "12",
          interval: "monthly",
          paidBeforeCount: "0",
          nextDueDate: "2027-01-15",
          openedOn: "2026-12-24",
        },
      });
      expect(screen.getByRole("status")).toHaveTextContent(/^Successfully added Home Credit$/);
      expect(screen.getByRole("heading", { level: 3, name: "Home Credit" })).toBeVisible();
      expect(screen.getByRole("button", { name: "Add loan" })).toHaveFocus();
    });

    it("keep every value in the form when they are refused", async () => {
      mockCommands({
        create_loan: () =>
          Promise.reject({
            kind: "validation",
            fields: [{ field: "paymentCount", message: "Enter a whole number." }],
          }),
      });
      render(<App />);
      await openLoans();

      const form = await addInstallmentLoan();

      expect(await form.findByRole("alert")).toHaveTextContent("Enter a whole number.");
      expect(form.getByRole("textbox", { name: "Total payments" })).toHaveFocus();
      expect(form.getByRole("textbox", { name: "Total payments" })).toHaveValue("12");
      expect(form.getByRole("textbox", { name: "Store or lender" })).toHaveValue("Home Credit");
      expect(form.getByRole("textbox", { name: "Bill" })).toHaveValue("1,500");
      expect(form.getByLabelText(/^Next payment due/)).toHaveValue("2027-01-15");
      expect(screen.queryByText(/Successfully/)).not.toBeInTheDocument();
    });

    it("that are due are added to a budget, which then points out nothing", async () => {
      const pointedOut: Budget = { ...DECEMBER, dueNotPlanned: [HOME_CREDIT_DUE] };
      const updated: Budget = {
        ...DECEMBER,
        plannedExpenses: [
          ...DECEMBER.plannedExpenses,
          {
            category: "loan-3",
            label: "Home Credit",
            isLoanDeleted: false,
            plannedCentavos: 150_000,
            spentCentavos: 0,
            leftCentavos: 150_000,
          },
        ],
      };
      const updateBudget = vi.fn((_: Record<string, unknown>) => updated);
      const getOverview = vi
        .fn()
        .mockReturnValueOnce({ ...overviewWith([HOME_CREDIT]), budgets: [pointedOut] })
        .mockReturnValueOnce({ ...overviewWith([HOME_CREDIT]), budgets: [updated] });
      mockCommands({ get_overview: getOverview, update_budget: updateBudget });
      render(<App />);
      await openBudgets();

      await userEvent.click(
        await screen.findByRole("button", { name: "Add to this budget, December" }),
      );
      const form = within(screen.getByRole("dialog", { name: "Edit budget" }));
      expect(form.getByRole("group", { name: "Planned expense 3" })).toBeVisible();
      await userEvent.click(form.getByRole("button", { name: "Save changes" }));

      await isClosed();
      expect(updateBudget.mock.lastCall?.[0]).toMatchObject({
        id: DECEMBER.id,
        input: {
          plannedExpenses: [
            { category: "food" },
            { category: "transport" },
            { category: "loan-3", amount: "1,500.00" },
          ],
        },
      });
      expect(screen.queryByText("Due and not planned:")).not.toBeInTheDocument();
      expect(screen.getByText("Home Credit")).toBeVisible();
      expect(screen.getByRole("region", { name: "Budgets" })).toHaveFocus();
    });

    it.each([
      ["See all loans", [HOME_CREDIT]],
      ["Go to Loans", []],
    ])("open from the home page with %s, with focus on their page", async (name, loans) => {
      mockCommands({ get_overview: () => overviewWith(loans) });
      render(<App />);

      await userEvent.click(await screen.findByRole("button", { name }));

      expect(screen.getByRole("main", { name: "Loans" })).toHaveFocus();
      expect(screen.getByRole("button", { name: "Add loan" })).toBeVisible();
    });

    it.each(["Budget", "Home"])("change the %s page when they are paid", async (pageName) => {
      const paidFor: Budget = { ...DECEMBER, spentCentavos: 870_000, remainingCentavos: 1_130_000 };
      const getOverview = vi
        .fn()
        .mockReturnValueOnce({ ...overviewWith([HOME_CREDIT]), budgets: [DECEMBER] })
        .mockReturnValueOnce({ ...overviewWith([HOME_CREDIT]), budgets: [paidFor] });
      mockCommands({ get_overview: getOverview, create_payment: () => LOAN_PAYMENT });
      render(<App />);
      await openLoans();
      const form = await openPaymentForm(HOME_CREDIT);
      await userEvent.click(form.getByRole("button", { name: "Save payment" }));
      await isClosed();

      await (pageName === "Home" ? openHome() : openBudgets());

      expect(screen.getByText("₱11,300.00")).toBeVisible();
      expect(screen.getByText("₱8,700.00 of ₱20,000.00 spent")).toBeVisible();
    });

    it("are paid, which every page shows", async () => {
      const paid: Loan = {
        ...HOME_CREDIT,
        paidCount: 4,
        paidCentavos: 600_000,
        leftCentavos: 1_200_000,
        nextDueDate: "2027-02-15",
      };
      const createPayment = vi.fn(() => LOAN_PAYMENT);
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([HOME_CREDIT]))
        .mockReturnValueOnce(
          overviewWith([paid], {
            accounts: [{ ...WALLET, balanceCentavos: 5_000 }],
            entries: [LOAN_PAYMENT],
          }),
        );
      mockCommands({ get_overview: getOverview, create_payment: createPayment });
      render(<App />);
      await openLoans();
      const form = await openPaymentForm(HOME_CREDIT);

      await userEvent.click(form.getByRole("button", { name: "Save payment" }));

      await isClosed();
      expect(createPayment).toHaveBeenCalledExactlyOnceWith({
        loanId: HOME_CREDIT.id,
        input: {
          amount: "",
          accountId: WALLET.id,
          date: "2026-12-24",
          shownLeftCentavos: 1_350_000,
        },
      });
      expect(screen.getByRole("status")).toHaveTextContent(/^Successfully recorded Home Credit$/);
      expect(screen.getByText("4/12 paid")).toBeVisible();
      expect(screen.getByText("Due Feb 15, 2027")).toBeVisible();
      expect(screen.getByRole("button", { name: /^Record payment, Home Credit/ })).toHaveFocus();
      await openIncomeExpense();
      expect(screen.getByRole("listitem")).toHaveTextContent("Home Credit");
      await openAccounts();
      expect(screen.getByText("₱50.00")).toBeVisible();
      await openHome();
      expect(screen.getAllByText("₱50.00")[0]).toBeVisible();
    });

    it("are borrowed, lent, and paid back, which every page shows", async () => {
      const lending: LoanEntry = {
        ...LOAN_PAYMENT,
        entryType: "lending",
        amountCentavos: 50_000,
        accountId: GCASH.id,
        loanId: BEN.id,
      };
      const accounts = [WALLET, GCASH];
      const createLoan = vi.fn().mockReturnValueOnce(ANA).mockReturnValueOnce(BEN);
      const createPayment = vi.fn(() => ({ ...lending, entryType: "repayment" }));
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([], { accounts }))
        .mockReturnValueOnce(overviewWith([ANA], { accounts }))
        .mockReturnValueOnce(
          overviewWith([BEN, ANA], {
            accounts: [WALLET, { ...GCASH, balanceCentavos: 40_000 }],
            entries: [lending],
          }),
        )
        .mockReturnValueOnce(
          overviewWith([{ ...BEN, paidCentavos: 20_000, leftCentavos: 30_000 }, ANA], {
            accounts: [WALLET, { ...GCASH, balanceCentavos: 60_000 }],
          }),
        );
      mockCommands({
        get_overview: getOverview,
        create_loan: createLoan,
        create_payment: createPayment,
      });
      render(<App />);
      await openLoans();

      let form = await openLoanForm();
      await userEvent.click(form.getByRole("radio", { name: "Personal loan" }));
      await userEvent.type(form.getByRole("textbox", { name: "Amount" }), "3000");
      await userEvent.type(form.getByRole("textbox", { name: "Who from" }), "Ana");
      await userEvent.selectOptions(form.getByRole("combobox"), "GCash (₱900.00)");
      await userEvent.click(form.getByRole("button", { name: "Save loan" }));
      await isClosed();
      expect(createLoan).toHaveBeenLastCalledWith({
        input: expect.objectContaining({ kind: "borrowed", name: "Ana", accountId: GCASH.id }),
      });

      form = await openLoanForm();
      await userEvent.click(form.getByRole("radio", { name: "Personal loan" }));
      await userEvent.click(form.getByRole("radio", { name: "I lent" }));
      await userEvent.click(form.getByRole("button", { name: "Save loan" }));
      await isClosed();
      expect(createLoan).toHaveBeenLastCalledWith({
        input: expect.objectContaining({ kind: "lent" }),
      });
      await openIncomeExpense();
      expect(screen.getByRole("listitem")).toHaveTextContent(/Lent.*Ben|Ben.*Lent/);

      await openLoans();
      form = await openPaymentForm(BEN, "Record money received");
      await userEvent.type(form.getByRole("textbox", { name: "Amount" }), "200");
      await userEvent.click(form.getByRole("button", { name: "Save payment" }));
      await isClosed();
      expect(createPayment).toHaveBeenCalledExactlyOnceWith({
        loanId: BEN.id,
        input: expect.objectContaining({ amount: "200", shownLeftCentavos: 50_000 }),
      });
      expect(screen.getByText("₱200.00 of ₱500.00 paid")).toBeVisible();
      await openAccounts();
      expect(screen.getByText("₱600.00")).toBeVisible();
    });

    describe("in their details", () => {
      const withDetails = (loanId: unknown) => ({
        ...overviewWith([HOME_CREDIT, ANA]),
        openLoan: loanId === HOME_CREDIT.id ? HOME_CREDIT_DETAILS : null,
      });
      const readLoans = ({ loanId }: Record<string, unknown>) => withDetails(loanId);
      const openButton = (name = "Home Credit") =>
        screen.findByRole("button", { name: `${name}, open loan` });
      const details = () => screen.queryByRole("region", { name: "Home Credit" });
      const list = () => screen.queryByRole("region", { name: "Loans" });

      async function openDetails() {
        await openLoans();
        await userEvent.click(await openButton());
        await vi.waitFor(() => expect(details()).toBeInTheDocument());
      }

      it("are opened with focus on them, and left with focus on the same loan", async () => {
        mockCommands({ get_overview: readLoans });
        render(<App />);

        await openDetails();
        expect(details()).toHaveFocus();
        expect(list()).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "Back to loans" }));
        expect(details()).not.toBeInTheDocument();
        expect(await openButton()).toHaveFocus();
      });

      it.each(["Loans", "Budget"])("are closed by %s in the navigation bar", async (name) => {
        mockCommands({ get_overview: readLoans });
        render(<App />);
        await openDetails();

        await userEvent.click(screen.getByRole("button", { name }));
        if (name === "Loans") {
          expect(screen.getByRole("button", { name })).toHaveFocus();
        } else {
          await openLoans();
        }

        expect(details()).not.toBeInTheDocument();
        expect(list()).toBeVisible();
      });

      it("are updated by a payment, and then have its button again", async () => {
        let isPaid = false;
        mockCommands({
          get_overview: ({ loanId }) => ({
            ...withDetails(loanId),
            openLoan: loanId
              ? { ...HOME_CREDIT_DETAILS, loan: isPaid ? HOME_CREDIT_DETAILS.loan : HOME_CREDIT }
              : null,
          }),
          create_payment: () => {
            isPaid = true;
            return LOAN_PAYMENT;
          },
        });
        render(<App />);
        await openDetails();
        expect(screen.getByText("₱13,500.00 left")).toBeVisible();

        const form = await openPaymentForm(HOME_CREDIT);
        await userEvent.click(form.getByRole("button", { name: "Save payment" }));

        await isClosed();
        expect(screen.getByText("₱12,000.00 left")).toBeVisible();
        expect(screen.getByRole("button", { name: /^Record payment/ })).toHaveFocus();
      });

      it("give way to the list, which gets focus, when the loan is gone", async () => {
        let isGone = false;
        mockCommands({
          get_overview: ({ loanId }) => (isGone ? overviewWith([ANA]) : withDetails(loanId)),
          create_payment: () => {
            isGone = true;
            return Promise.reject({ kind: "notFound", message: "This loan no longer exists." });
          },
        });
        render(<App />);
        await openDetails();
        const form = await openPaymentForm(HOME_CREDIT);

        await userEvent.click(form.getByRole("button", { name: "Save payment" }));
        await form.findByRole("alert");
        await userEvent.click(form.getByRole("button", { name: "Cancel" }));

        expect(details()).not.toBeInTheDocument();
        expect(list()).toHaveFocus();
      });

      it("explain why they cannot be read, and are there after trying again", async () => {
        let fails = false;
        mockCommands({
          get_overview: ({ loanId }) => (fails ? Promise.reject(STORAGE_ERROR) : withDetails(loanId)),
        });
        render(<App />);
        await openLoans();
        const button = await openButton();
        fails = true;
        await userEvent.click(button);
        expect(await screen.findByRole("alert")).toHaveTextContent(STORAGE_ERROR.message);
        expect(list()).toHaveFocus();

        fails = false;
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));

        await vi.waitFor(() => expect(details()).toHaveFocus());
      });

      it.each([
        ["Loans", null],
        ["Home", openHome],
        ["Budget", openBudgets],
        ["Income/Expense", openIncomeExpense],
        ["Accounts", openAccounts],
      ])("are opened by a notification on the page %s", async (_, openPage) => {
        mockCommands({ get_overview: readLoans, create_payment: () => LOAN_PAYMENT });
        render(<App />);
        await openLoans();
        const form = await openPaymentForm(HOME_CREDIT);
        await userEvent.click(form.getByRole("button", { name: "Save payment" }));
        await isClosed();
        expect(screen.getByRole("status")).toHaveTextContent(/^Successfully recorded Home Credit$/);
        await openPage?.();

        await userEvent.click(screen.getByRole("button", { name: "Open loan Home Credit" }));

        await vi.waitFor(() => expect(details()).toHaveFocus());
        expect(screen.getByRole("main", { name: "Loans" })).toBeVisible();
      });

      describe("and in the list, are corrected", () => {
        const NEW: Loan = { ...HOME_CREDIT, name: "Home Credit PH" };
        const openLoanButton = () => screen.queryByRole("button", { name: /^Open loan/ });

        /** The overview has `NEW` after the first change, and no such loan after it was deleted. */
        function answerWith(handlers: Parameters<typeof mockCommands>[0], hasPayments = false) {
          const saved = { loan: { ...HOME_CREDIT, hasPayments } as Loan | null };
          const answers = Object.entries(handlers ?? {}).map(([command, handler]) => [
            command,
            (args: Record<string, unknown>) => {
              const answer = handler(args);
              saved.loan = command === "delete_loan" ? null : { ...NEW, hasPayments };
              return answer;
            },
          ]);
          mockCommands({
            get_overview: ({ loanId }) => ({
              ...overviewWith([...(saved.loan ? [saved.loan] : []), ANA]),
              openLoan:
                saved.loan && loanId === saved.loan.id
                  ? { ...HOME_CREDIT_DETAILS, loan: saved.loan }
                  : null,
            }),
            ...Object.fromEntries(answers),
          });
        }

        async function openFrom(place: string) {
          render(<App />);
          await (place === "details" ? openDetails() : openLoans());
          await openButtonOrDetails();
        }
        const openButtonOrDetails = () =>
          screen.findByRole("button", { name: /^Delete Home Credit,/ });
        const act = (action: string) =>
          userEvent.click(screen.getByRole("button", { name: new RegExp(`^${action} Home Credit`) }));

        it.each(["details", "list"])("when they are edited from the %s", async (place) => {
          const updateLoan = vi.fn((_: Record<string, unknown>) => NEW);
          answerWith({ update_loan: updateLoan });
          await openFrom(place);
          await act("Edit");
          const form = within(await screen.findByRole("dialog", { name: "Edit loan" }));

          await userEvent.type(form.getByRole("textbox", { name: "Store or lender" }), " PH");
          await userEvent.click(form.getByRole("button", { name: "Save changes" }));

          await isClosed();
          expect(updateLoan).toHaveBeenCalledExactlyOnceWith({
            id: HOME_CREDIT.id,
            input: expect.objectContaining({
              name: "Home Credit PH",
              amount: "1,500.00",
              openedOn: "2026-12-24",
            }),
          });
          expect(screen.getByRole("status")).toHaveTextContent(
            /^Successfully updated Home Credit PH$/,
          );
          expect(openLoanButton()).toBeVisible();
          expect(screen.getByRole("heading", { name: /^Home Credit PH/ })).toBeVisible();
          expect(screen.getByRole("button", { name: /^Edit Home Credit PH/ })).toHaveFocus();
        });

        it("when they have payments, with only another name", async () => {
          const renameLoan = vi.fn((_: Record<string, unknown>) => NEW);
          answerWith({ rename_loan: renameLoan }, true);
          await openFrom("list");
          await act("Edit");
          const form = within(await screen.findByRole("dialog", { name: "Edit loan" }));

          await userEvent.type(form.getByRole("textbox"), " PH");
          await userEvent.click(form.getByRole("button", { name: "Save changes" }));

          await isClosed();
          expect(renameLoan).toHaveBeenCalledExactlyOnceWith({
            id: HOME_CREDIT.id,
            name: "Home Credit PH",
          });
          expect(screen.getByRole("status")).toHaveTextContent(/^Successfully updated/);
        });

        it.each(["details", "list"])("when they are deleted from the %s", async (place) => {
          const deleteLoan = vi.fn((_: Record<string, unknown>) => null);
          answerWith({ delete_loan: deleteLoan });
          await openFrom(place);
          await act("Delete");

          await userEvent.click(screen.getByRole("button", { name: "Delete loan" }));

          await isClosed();
          expect(deleteLoan).toHaveBeenCalledExactlyOnceWith({ id: HOME_CREDIT.id });
          expect(screen.getByRole("status")).toHaveTextContent(/^Successfully deleted Home Credit$/);
          // There is nothing left to open
          expect(openLoanButton()).not.toBeInTheDocument();
          expect(details()).not.toBeInTheDocument();
          expect(screen.getAllByRole("listitem")).toHaveLength(1);
          expect(list()).toHaveFocus();
        });

        it("when a payment is deleted, after which the loan can still be opened", async () => {
          let isDeleted = false;
          const deletePayment = vi.fn((_: Record<string, unknown>) => {
            isDeleted = true;
            return null;
          });
          mockCommands({
            get_overview: ({ loanId }) => ({
              ...overviewWith([HOME_CREDIT]),
              openLoan: loanId
                ? isDeleted
                  ? { ...HOME_CREDIT_DETAILS, loan: HOME_CREDIT, history: [] }
                  : HOME_CREDIT_DETAILS
                : null,
            }),
            delete_payment: deletePayment,
          });
          render(<App />);
          await openDetails();
          await userEvent.click(screen.getByRole("button", { name: /^Delete Loan payment/ }));

          await userEvent.click(screen.getByRole("button", { name: "Delete payment" }));

          await isClosed();
          expect(deletePayment).toHaveBeenCalledExactlyOnceWith({ id: LOAN_PAYMENT.id });
          expect(screen.getByText("₱13,500.00 left")).toBeVisible();
          expect(screen.getByRole("group", { name: "History" })).toHaveFocus();
          expect(screen.getByRole("status")).toHaveTextContent(/^Successfully deleted Home Credit$/);
          await userEvent.click(openLoanButton() as HTMLElement);
          await vi.waitFor(() => expect(details()).toHaveFocus());
        });

        it.each([
          ["Edit", "update_loan", "Save changes", "inUse", "This loan has payments."],
          ["Delete", "delete_loan", "Delete loan", "notFound", "This loan no longer exists."],
        ])("but not when %s is refused, which updates the page", async (...values) => {
          const [action, command, button, kind, message] = values;
          let count = 0;
          mockCommands({
            get_overview: () => {
              count += 1;
              return overviewWith(count === 1 ? [HOME_CREDIT] : []);
            },
            [command]: () => Promise.reject({ kind, message }),
          });
          await openFrom("list");
          await act(action);

          await userEvent.click(await screen.findByRole("button", { name: button }));

          expect(await screen.findByRole("alert")).toHaveTextContent(message);
          expect(await screen.findByText(/^You have no loans yet/)).toBeInTheDocument();
          expect(screen.getByRole("status")).toBeEmptyDOMElement();
        });

        it("on a new day, with what is saved by then", async () => {
          answerWith({});
          await openFrom("list");
          vi.setSystemTime(new Date("2026-12-25T00:01"));

          await act("Edit");

          expect(await screen.findByRole("dialog", { name: "Edit loan" })).toBeVisible();
        });
      });

      it("are not there when a notification is about something else", async () => {
        mockCommands({ get_overview: readLoans, create_entry: () => lunch });
        render(<App />);
        await openIncomeExpense();
        await logExpense("12.5");

        await isClosed();
        expect(screen.getByRole("status")).toHaveTextContent(/^Successfully logged/);
        expect(screen.queryByRole("button", { name: /^Open loan/ })).not.toBeInTheDocument();
      });
    });

    it("that changed or are gone are explained, and the list is updated", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewWith([HOME_CREDIT]))
        .mockReturnValueOnce(overviewWith([]));
      mockCommands({
        get_overview: getOverview,
        create_payment: () =>
          Promise.reject({ kind: "notFound", message: "This loan no longer exists." }),
      });
      render(<App />);
      await openLoans();
      const form = await openPaymentForm(HOME_CREDIT);

      await userEvent.click(form.getByRole("button", { name: "Save payment" }));

      expect(await form.findByRole("alert")).toHaveTextContent(
        "Not saved. This loan no longer exists.",
      );
      expect(await screen.findByText(/^You have no loans yet/)).toBeInTheDocument();
      await userEvent.click(form.getByRole("button", { name: "Cancel" }));
      expect(screen.getByRole("region", { name: "Loans" })).toHaveFocus();
    });

    it.each([
      ["the loan form", () => openLoanForm(), "New loan"],
      ["the payment form", () => openPaymentForm(HOME_CREDIT), "Record payment"],
    ])("lead from %s to the Accounts page without accounts", async (_, open, title) => {
      mockCommands({ get_overview: () => overviewWith([HOME_CREDIT], { accounts: [] }) });
      render(<App />);
      await openLoans();
      const form = await open();
      if (title === "New loan") {
        await userEvent.click(form.getByRole("radio", { name: "Personal loan" }));
      }

      await userEvent.click(form.getByRole("button", { name: "Go to Accounts" }));

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("main", { name: "Accounts" })).toHaveFocus();
    });

    describe("on a new day", () => {
      const overdue: Loan = { ...HOME_CREDIT, paidCount: 5, leftCentavos: 1_050_000 };

      it.each([
        ["the loan form", () => openLoanForm()],
        ["the payment form", () => openPaymentForm(HOME_CREDIT)],
      ])("are read again before %s opens, which then starts with that day", async (name, open) => {
        const getOverview = vi
          .fn()
          .mockReturnValueOnce(overviewWith([HOME_CREDIT]))
          .mockReturnValue({ ...overviewWith([overdue]), today: "2026-12-25" });
        mockCommands({ get_overview: getOverview });
        render(<App />);
        await openLoans();
        await screen.findByRole("button", { name: "Add loan" });

        vi.setSystemTime(new Date("2026-12-25T00:01"));
        const form = await open();

        expect(getOverview).toHaveBeenCalledTimes(2);
        if (name === "the loan form") {
          await userEvent.click(form.getByRole("radio", { name: "Personal loan" }));
          expect(form.getByLabelText(/^Date borrowed/)).toHaveValue("2026-12-25");
        } else {
          expect(form.getByText("Home Credit · 6 of 12")).toBeVisible();
          expect(form.getByLabelText(/^Date paid/)).toHaveValue("2026-12-25");
        }
      });
    });
  });

  describe("moving between pages", () => {
    it("moves focus to the page area", async () => {
      mockCommands({ get_overview: () => overviewOf([lunch]) });
      render(<App />);

      await openIncomeExpense();
      expect(screen.getByRole("main", { name: "Income/Expense" })).toHaveFocus();

      await openHome();
      expect(screen.getByRole("main", { name: "Home" })).toHaveFocus();
    });

    it("changes nothing when the open page is chosen", async () => {
      mockCommands({ get_overview: () => overviewOf([lunch]) });
      render(<App />);
      await openIncomeExpense();
      const page = screen.getByRole("main");

      await openIncomeExpense();

      expect(screen.getByRole("main")).toBe(page);
      expect(screen.getByRole("button", { name: "Income/Expense" })).toHaveFocus();
    });

    it("returns to the home page with the Home button", async () => {
      mockCommands();
      render(<App />);
      await openIncomeExpense();

      await userEvent.click(screen.getByRole("button", { name: "Home" }));

      expect(screen.getByRole("main", { name: "Home" })).toHaveFocus();
      expect(screen.getByRole("button", { name: "Home" })).toHaveAttribute("aria-current", "page");
    });

    it("marks the page that is open", async () => {
      mockCommands();
      render(<App />);
      const pageButton = screen.getByRole("button", { name: "Income/Expense" });
      const name = screen.getByRole("button", { name: /^Pocket/ });
      expect(name).toHaveAttribute("aria-current", "page");
      expect(pageButton).not.toHaveAttribute("aria-current");

      await openIncomeExpense();

      expect(pageButton).toHaveAttribute("aria-current", "page");
      expect(name).not.toHaveAttribute("aria-current");
    });

    it("keeps a notification for its full 5 seconds", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        mockCommands({ create_entry: () => lunch, get_overview: () => overviewOf([lunch]) });
        render(<App />);
        await openIncomeExpense();
        await logExpense("12.50");
        await vi.waitFor(() => expect(screen.getByRole("status")).not.toBeEmptyDOMElement());
        const shownAt = Date.now();

        await openHome();
        await act(() => vi.advanceTimersByTimeAsync(4_800 - (Date.now() - shownAt)));
        expect(screen.getByRole("status")).toHaveTextContent("Successfully logged");

        await act(() => vi.advanceTimersByTimeAsync(300));
        expect(screen.getByRole("status")).toBeEmptyDOMElement();
      } finally {
        vi.useRealTimers();
      }
    });

    it("keeps older entries revealed", async () => {
      const getOverview = vi.fn(({ limit }: Record<string, unknown>) =>
        overviewOf(limit === 200 ? [lunch, { ...lunch, id: 2, note: "Older" }] : [lunch], true),
      );
      mockCommands({ get_overview: getOverview });
      render(<App />);
      await openIncomeExpense();
      await userEvent.click(await screen.findByRole("button", { name: "Show more" }));
      expect(await screen.findByText("Older")).toBeVisible();

      await openHome();
      await openIncomeExpense();

      expect(screen.getByText("Older")).toBeVisible();
      expect(getOverview).toHaveBeenCalledTimes(2);
    });
  });


  describe("the navigation bar", () => {
    const barButton = () => screen.getByRole("button", { name: "Navigation bar" });
    const isBarOpen = () => barButton().getAttribute("aria-expanded") === "true";

    it("collapses and expands in a wide window, with focus staying on its button", async () => {
      mockCommands();
      render(<App />);
      expect(isBarOpen()).toBe(true);

      barButton().focus();
      await userEvent.keyboard("{Enter}");
      expect(isBarOpen()).toBe(false);
      expect(barButton()).toHaveFocus();
      expect(screen.getByRole("main")).not.toHaveAttribute("inert");

      await openIncomeExpense();
      expect(screen.getByRole("main", { name: "Income/Expense" })).toBeInTheDocument();
      expect(isBarOpen()).toBe(false);

      await userEvent.click(barButton());
      expect(isBarOpen()).toBe(true);
    });

    it("moves focus to its button when it disappears because the window got narrow", () => {
      mockCommands();
      render(<App />);
      screen.getByRole("button", { name: "Income/Expense" }).focus();

      setWindowWidth(500);

      expect(isBarOpen()).toBe(false);
      expect(barButton()).toHaveFocus();
    });

    it("leaves focus alone when it disappears without having it", () => {
      mockCommands();
      render(<App />);
      const name = screen.getByRole("button", { name: /^Pocket/ });
      name.focus();

      setWindowWidth(500);

      expect(name).toHaveFocus();
    });

    describe("in a narrow window", () => {
      async function openBar() {
        setWindowWidth(360);
        mockCommands();
        render(<App />);
        expect(isBarOpen()).toBe(false);
        await userEvent.click(barButton());
        expect(isBarOpen()).toBe(true);
      }

      it("keeps the page behind it out of reach while it is open", async () => {
        await openBar();
        expect(screen.getByRole("main")).toHaveAttribute("inert");

        await userEvent.click(barButton());

        expect(isBarOpen()).toBe(false);
        expect(screen.getByRole("main")).not.toHaveAttribute("inert");
        expect(barButton()).toHaveFocus();
      });

      it("closes with Escape, and moves focus from inside it to its button", async () => {
        await openBar();
        screen.getByRole("button", { name: "Income/Expense" }).focus();

        await userEvent.keyboard("{Escape}");

        expect(isBarOpen()).toBe(false);
        expect(barButton()).toHaveFocus();
      });

      it("closes together with an open tooltip", async () => {
        await openBar();
        await userEvent.hover(barButton());
        expect(screen.getByRole("tooltip")).toBeVisible();

        await userEvent.keyboard("{Escape}");

        expect(isBarOpen()).toBe(false);
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
      });

      it.each(["navigation", "banner"])(
        "stays open when an empty part of it is pressed (%s), because it covers the whole window",
        async (part) => {
          await openBar();

          await userEvent.click(screen.getByRole(part));

          expect(isBarOpen()).toBe(true);
        },
      );

      it("closes when another page is chosen, and focus moves to that page", async () => {
        await openBar();
        await openIncomeExpense();
        expect(isBarOpen()).toBe(false);
        expect(screen.getByRole("main", { name: "Income/Expense" })).toHaveFocus();

        await userEvent.click(barButton());
        await openHome();

        expect(isBarOpen()).toBe(false);
        expect(screen.getByRole("main", { name: "Home" })).toHaveFocus();
      });

      it("closes when the open page is chosen, which stays as it is", async () => {
        await openBar();
        const page = screen.getByRole("main");

        await openHome();

        expect(isBarOpen()).toBe(false);
        expect(screen.getByRole("main")).toBe(page);
        expect(screen.getByRole("button", { name: /^Pocket/ })).toHaveFocus();

        await openIncomeExpense();
        await userEvent.click(barButton());
        await openIncomeExpense();
        expect(isBarOpen()).toBe(false);
        expect(barButton()).toHaveFocus();
      });

      it("never lets focus rest on its button on the way to another page", async () => {
        await openBar();
        const onFocus = vi.fn();
        barButton().addEventListener("focus", onFocus);

        await openIncomeExpense();

        expect(onFocus).not.toHaveBeenCalled();
      });
    });
  });

  describe("the look", () => {
    const sakuraToggle = () => screen.getByRole("switch", { name: "Sakura Mode" });
    const modeToggle = () => screen.getByRole("button", { name: /^(Dark|Light) Mode$/ });
    const look = () => {
      const { mode, theme } = document.documentElement.dataset;
      return `${mode} ${theme}`;
    };

    it.each([
      ["mode", modeToggle, "light standard"],
      ["theme", sakuraToggle, "dark sakura"],
    ] as const)("changes its %s on every page, and nothing else", async (_, toggle, other) => {
      const getOverview = vi.fn(() => ({ ...overviewOf([lunch]), loans: [HOME_CREDIT] }));
      mockCommands({ get_overview: getOverview });
      render(<App />);
      expect(look()).toBe("dark standard");

      let expected = "dark standard";
      for (const [open, name] of [
        [openHome, "Home"],
        [openIncomeExpense, "Income/Expense"],
        [openAccounts, "Accounts"],
        [openBudgets, "Budget"],
        [openLoans, "Loans"],
      ] as const) {
        await open();
        const page = screen.getByRole("main", { name });
        const { textContent } = page;
        const reads = getOverview.mock.calls.length;
        expected = expected === "dark standard" ? other : "dark standard";

        await userEvent.click(toggle());

        expect(look()).toBe(expected);
        expect(toggle()).toHaveFocus();
        expect(screen.getByRole("main", { name })).toBe(page);
        expect(page).toHaveTextContent(textContent ?? "");
        expect(getOverview).toHaveBeenCalledTimes(reads);
        expect(screen.getByRole("status")).toBeEmptyDOMElement();
      }
    });

    it("can be any of the four, in any order", async () => {
      mockCommands();
      render(<App />);

      for (const [toggle, expected, name, isSakuraOn] of [
        [modeToggle, "light standard", "Light Mode", "false"],
        [sakuraToggle, "light sakura", "Light Mode", "true"],
        [modeToggle, "dark sakura", "Dark Mode", "true"],
        [modeToggle, "light sakura", "Light Mode", "true"],
        [sakuraToggle, "light standard", "Light Mode", "false"],
        [modeToggle, "dark standard", "Dark Mode", "false"],
      ] as const) {
        await userEvent.click(toggle());

        expect(look()).toBe(expected);
        expect(modeToggle()).toHaveAccessibleName(name);
        expect(sakuraToggle()).toHaveAttribute("aria-checked", isSakuraOn);
      }
    });

    it("leaves the bar of a narrow window open", async () => {
      setWindowWidth(360);
      mockCommands();
      render(<App />);
      const barButton = screen.getByRole("button", { name: "Navigation bar" });
      await userEvent.click(barButton);

      await userEvent.click(modeToggle());
      await userEvent.click(sakuraToggle());

      expect(look()).toBe("light sakura");
      expect(barButton).toHaveAttribute("aria-expanded", "true");
    });

    it("is saved, with one message at the toggles on every page while that fails", async () => {
      let canSave = false;
      const setLook = vi.fn((_: Record<string, unknown>) => {
        if (!canSave) {
          throw STORAGE_ERROR;
        }
        return null;
      });
      mockCommands({ set_look: setLook });
      render(<App />);
      const message = () => screen.queryByText("Not saved. It lasts until you close Pocket.");

      await userEvent.click(modeToggle());
      expect(setLook).toHaveBeenLastCalledWith({ look: { mode: "light", theme: "standard" }, choice: expect.any(Number) });
      expect(look()).toBe("light standard");
      expect(modeToggle()).toHaveAccessibleDescription(/Not saved\./);
      expect(sakuraToggle()).not.toHaveAccessibleDescription();
      await userEvent.click(sakuraToggle());
      expect(message()).toBeInTheDocument();
      expect(sakuraToggle()).toHaveAccessibleDescription(/Not saved\./);
      expect(screen.getByRole("status")).toBeEmptyDOMElement();

      await openAccounts();
      expect(message()).toBeInTheDocument();

      canSave = true;
      await userEvent.click(sakuraToggle());
      expect(setLook).toHaveBeenLastCalledWith({ look: { mode: "light", theme: "standard" }, choice: expect.any(Number) });
      expect(look()).toBe("light standard");
      expect(message()).not.toBeInTheDocument();
    });
  });
});
