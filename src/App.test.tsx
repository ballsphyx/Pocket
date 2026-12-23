import { clearMocks } from "@tauri-apps/api/mocks";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { mockCommands } from "./api/mock-commands";
import type { Entry } from "./api/types";
import { pressEscape, setWindowWidth } from "./test-helpers";

const STORAGE_ERROR = { kind: "storage", message: "Your saved entries could not be opened." };

const lunch: Entry = {
  id: 1,
  entryType: "expense",
  amountCentavos: 1250,
  category: "food",
  note: "Lunch",
  occurredAt: "2026-12-23T18:30",
};

afterEach(clearMocks);

function overviewOf(entries: Entry[], hasMore = false, balanceCentavos = -1250) {
  return { entries, hasMore, recentlyAdded: entries, balanceCentavos };
}

async function openIncomeExpense() {
  await userEvent.click(screen.getByRole("button", { name: "Income/Expense" }));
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

      expect(getOverview).toHaveBeenCalledExactlyOnceWith({ limit: 100 });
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
      await vi.waitFor(() => expect(getOverview).toHaveBeenLastCalledWith({ limit: 200 }));
      await userEvent.click(screen.getByRole("button", { name: "Show more" }));
      await vi.waitFor(() => expect(getOverview).toHaveBeenLastCalledWith({ limit: 300 }));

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
      expect(getOverview).toHaveBeenLastCalledWith({ limit: 200 });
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
    const NOT_FOUND = { kind: "notFound", message: "This entry no longer exists." };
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

      expect(await dialog.findByRole("alert")).toHaveTextContent("This entry no longer exists.");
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
      note: "December pay",
      occurredAt: "2025-12-01T09:05",
    };

    it("opens on the home page, with the balance and the entries added last", async () => {
      mockCommands({
        get_overview: () => ({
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

    it("says on both pages that entries are loading", async () => {
      mockCommands({ get_overview: () => new Promise(() => {}) });
      render(<App />);

      expect(await screen.findByText("Loading your entries…")).toBeVisible();
      expect(screen.queryByText("Total Balance")).not.toBeInTheDocument();
      await openIncomeExpense();
      expect(screen.getByText("Loading your entries…")).toBeVisible();
    });

    it("shows a failure on both pages, and trying again on one updates both", async () => {
      const getOverview = vi
        .fn()
        .mockRejectedValueOnce(STORAGE_ERROR)
        .mockReturnValueOnce(overviewOf([lunch]));
      mockCommands({ get_overview: getOverview });
      render(<App />);

      expect(await screen.findByRole("alert")).toHaveTextContent(STORAGE_ERROR.message);
      await openIncomeExpense();
      expect(screen.getByRole("alert")).toHaveTextContent(STORAGE_ERROR.message);
      await openHome();
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));

      expect(await screen.findByText("Lunch")).toBeVisible();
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

      it.each(["the page", "the empty part of the header"])(
        "closes with a press on %s, and moves focus from inside it to its button",
        async (place) => {
          await openBar();
          screen.getByRole("button", { name: "Income/Expense" }).focus();
          const outside =
            place === "the page"
              ? document.querySelector(".bg-backdrop")
              : screen.getByRole("banner");

          await userEvent.click(outside as HTMLElement);

          expect(isBarOpen()).toBe(false);
          expect(barButton()).toHaveFocus();
        },
      );

      it("stays open when something inside it is pressed that is not a button", async () => {
        await openBar();

        await userEvent.click(screen.getByRole("navigation"));

        expect(isBarOpen()).toBe(true);
      });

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
});
