import { clearMocks } from "@tauri-apps/api/mocks";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { mockCommands } from "./api/mock-commands";
import type { Entry } from "./api/types";
import { pressEscape } from "./test-helpers";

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
  return { entries, hasMore, balanceCentavos };
}

async function logExpense(amount: string) {
  await userEvent.type(await screen.findByRole("textbox", { name: "Amount" }), amount);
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
      await screen.findByText("Lunch");

      expect(getOverview).toHaveBeenCalledExactlyOnceWith({ limit: 100 });
    });

    it("invites the user to log a first entry when there are none", async () => {
      mockCommands();

      render(<App />);

      expect(await screen.findByText(/log your first entry/i)).toBeVisible();
    });

    it("offers to try again after a failure, and never shows an empty list instead", async () => {
      const getOverview = vi
        .fn()
        .mockRejectedValueOnce(STORAGE_ERROR)
        .mockReturnValueOnce(overviewOf([lunch]));
      mockCommands({ get_overview: getOverview });

      render(<App />);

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

      await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
      await screen.findByText("Lunch");

      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();
    });

    it("can load the form again if its categories fail to load", async () => {
      const listCategories = vi
        .fn()
        .mockRejectedValueOnce("unexpected")
        .mockReturnValueOnce({ income: [], expense: [] });
      mockCommands({ list_categories: listCategories });

      render(<App />);
      await userEvent.click(await screen.findByRole("button", { name: "Try again" }));

      expect(await screen.findByRole("textbox", { name: "Amount" })).toBeVisible();
    });
  });

  describe("showing more entries", () => {
    it("shows 100 more at a time", async () => {
      const getOverview = vi.fn(({ limit }: Record<string, unknown>) =>
        overviewOf([lunch], Number(limit) < 300),
      );
      mockCommands({ get_overview: getOverview });
      render(<App />);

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
      await userEvent.click(await screen.findByRole("button", { name: "Show more" }));

      await logExpense("5");

      await vi.waitFor(() => expect(getOverview).toHaveBeenCalledTimes(3));
      expect(getOverview).toHaveBeenLastCalledWith({ limit: 200 });
    });
  });

  describe("logging an entry", () => {
    it("saves it, confirms it, empties the form, and lists it", async () => {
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
      expect(screen.getByRole("status")).toHaveTextContent("Expense of ₱12.50 saved.");
      expect(screen.getByRole("textbox", { name: "Amount" })).toHaveValue("");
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

      await logExpense("12.50");

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Your change was saved, but the list could not be updated.",
      );
      expect(screen.getByRole("status")).toHaveTextContent("Expense of ₱12.50 saved.");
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
      await userEvent.click(await screen.findByRole("button", { name: "Show more" }));
      await logExpense("12.50");
      expect(await screen.findByText("Lunch")).toBeVisible();

      await act(async () => slow.resolve(overviewOf([])));

      expect(screen.getByText("Lunch")).toBeVisible();
    });
  });

  describe("the Total Balance", () => {
    it("is shown once entries are ready", async () => {
      const { promise, resolve } = Promise.withResolvers();
      mockCommands({ get_overview: () => promise });
      render(<App />);
      await screen.findByText("Loading your entries…");
      expect(screen.queryByText("₱0.00")).not.toBeInTheDocument();

      resolve(overviewOf([], false, 0));

      expect(await screen.findByText("₱0.00")).toBeVisible();
    });

    it("changes after an entry is saved", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([], false, 10_000))
        .mockReturnValueOnce(overviewOf([lunch], false, 8_750));
      mockCommands({ get_overview: getOverview, create_entry: () => lunch });
      render(<App />);
      expect(await screen.findByText("₱100.00")).toBeVisible();

      await logExpense("12.50");

      expect(await screen.findByText("₱87.50")).toBeVisible();
      expect(screen.queryByText("₱100.00")).not.toBeInTheDocument();
    });

    it("is not shown as zero or left out of date when loading fails", async () => {
      const getOverview = vi
        .fn()
        .mockReturnValueOnce(overviewOf([], false, 10_000))
        .mockRejectedValueOnce(STORAGE_ERROR);
      mockCommands({ get_overview: getOverview, create_entry: () => lunch });
      render(<App />);

      await logExpense("12.50");

      expect(await screen.findByRole("alert")).toBeVisible();
      expect(screen.queryByText("₱0.00")).not.toBeInTheDocument();
      expect(screen.queryByText("₱100.00")).not.toBeInTheDocument();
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
      expect(screen.getByRole("status")).toHaveTextContent("Expense of ₱15.00 updated.");
      expect(entriesSection().getByText("₱15.00")).toBeVisible();
      expect(screen.getByText("-₱15.00")).toBeVisible();
      expect(screen.getByRole("button", { name: /^Edit / })).toHaveFocus();
    });

    it("leaves the new-entry form as it was", async () => {
      mockCommands({ get_overview: () => overviewOf([lunch]), update_entry: () => corrected });
      render(<App />);
      const newAmount = await screen.findByRole("textbox", { name: "Amount" });
      await userEvent.type(newAmount, "99");

      await saveAmount("15");

      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(newAmount).toHaveValue("99");
    });

    it("keeps the entry when an edit is cancelled", async () => {
      const updateEntry = vi.fn();
      mockCommands({ get_overview: () => overviewOf([lunch]), update_entry: updateEntry });
      render(<App />);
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
      const dialog = await openDialogWith("Delete");

      await userEvent.click(dialog.getByRole("button", { name: "Delete entry" }));

      expect(await screen.findByText(/log your first entry/i)).toBeVisible();
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(deleteEntry).toHaveBeenCalledExactlyOnceWith({ id: lunch.id });
      expect(screen.getByRole("status")).toHaveTextContent("Expense of ₱12.50 deleted.");
      expect(screen.getByText("₱0.00")).toBeVisible();
      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();
    });

    it("keeps the entry when deleting it is cancelled", async () => {
      const deleteEntry = vi.fn();
      mockCommands({ get_overview: () => overviewOf([lunch]), delete_entry: deleteEntry });
      render(<App />);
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

      await saveAmount("15");

      expect(await screen.findByRole("alert")).toHaveTextContent(/your change was saved/i);
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByRole("status")).toHaveTextContent("Expense of ₱15.00 updated.");
      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();

      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByText("₱15.00")).toBeVisible();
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
      const dialog = await openDialogWith("Delete");

      await userEvent.click(dialog.getByRole("button", { name: "Delete entry" }));

      expect(await dialog.findByRole("alert")).toHaveTextContent("This entry no longer exists.");
      expect(await screen.findByText(/log your first entry/i)).toBeVisible();
      await userEvent.click(dialog.getByRole("button", { name: "Keep entry" }));
      expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();
    });
  });
});
