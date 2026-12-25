import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { CommandError, EditableEntry } from "../api/types";
import { GCASH, pressEscape, WALLET } from "../test-helpers";
import { EntryFormDialog } from "./EntryFormDialog";

const lunch: EditableEntry = {
  id: 7,
  entryType: "expense",
  amountCentavos: 125_050,
  category: "food",
  accountId: 1,
  toAccountId: null,
  loanId: null,
  note: "Lunch with Sam",
  occurredAt: "2026-12-22T18:30",
};

const UNCHANGED_INPUT = {
  entryType: "expense",
  amount: "1,250.50",
  category: "food",
  accountId: 1,
  toAccountId: null,
  note: "Lunch with Sam",
  date: "2026-12-22",
  time: "18:30",
};

function renderDialog(
  props: Partial<Parameters<typeof EntryFormDialog>[0]> = {},
): { onClose: ReturnType<typeof vi.fn> } {
  const onClose = vi.fn();
  render(
    <EntryFormDialog
      entry={lunch}
      categories={categories}
      accounts={[WALLET, GCASH]}
      onSave={async () => null}
      onClose={onClose}
      fallbackFocus={createRef()}
      {...props}
    />,
  );
  return { onClose };
}

function editForm() {
  return within(screen.getByRole("dialog", { name: "Edit entry" }));
}

function discardQuestion() {
  return screen.queryByRole("dialog", { name: "Discard your changes?" });
}

function failWith(error: CommandError) {
  return vi.fn(async () => error);
}

describe("EntryFormDialog", () => {
  it("starts with the entry's current values", () => {
    renderDialog();

    expect(editForm().getByRole("radio", { name: "Expense" })).toBeChecked();
    expect(editForm().getByRole("textbox", { name: "Amount" })).toHaveValue("1,250.50");
    expect(editForm().getByRole("combobox", { name: "Category" })).toHaveDisplayValue("Food");
    expect(editForm().getByRole("textbox", { name: "Note" })).toHaveValue("Lunch with Sam");
    expect(editForm().getByLabelText("Date")).toHaveValue("2026-12-22");
    expect(editForm().getByLabelText("Time")).toHaveValue("18:30");
  });

  it("starts on the chosen type", () => {
    renderDialog({ entry: { ...lunch, entryType: "income", category: "salary" } });

    expect(editForm().getByRole("radio", { name: "Income" })).toHaveFocus();
  });

  it("starts with an empty note for an entry without one", () => {
    renderDialog({ entry: { ...lunch, note: null } });

    expect(editForm().getByRole("textbox", { name: "Note" })).toHaveValue("");
  });

  it("says that clearing the date and time keeps the current one", () => {
    renderDialog();

    expect(editForm().getByLabelText("Date")).toHaveAccessibleDescription(
      "Leave both empty to keep the current date and time.",
    );
  });

  it("saves the changed values", async () => {
    const onSave = vi.fn(async () => null);
    renderDialog({ onSave });
    const amount = editForm().getByRole("textbox", { name: "Amount" });

    await userEvent.clear(amount);
    await userEvent.type(amount, "12.50");
    await userEvent.click(editForm().getByRole("button", { name: "Save changes" }));

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...UNCHANGED_INPUT, amount: "12.50" });
  });

  it("saves only once when submitted again while saving", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const onSave = vi.fn(() => promise);
    renderDialog({ onSave });
    const save = editForm().getByRole("button", { name: "Save changes" });

    await userEvent.click(save);
    await userEvent.click(save);
    await userEvent.type(editForm().getByRole("textbox", { name: "Amount" }), "{Enter}");

    expect(onSave).toHaveBeenCalledOnce();
    expect(save).toBeDisabled();
    resolve(null);
    await vi.waitFor(() => expect(save).toBeEnabled());
  });

  it("does not close while saving", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const { onClose } = renderDialog({ onSave: () => promise });
    await userEvent.type(editForm().getByRole("textbox", { name: "Note" }), "!");
    await userEvent.click(editForm().getByRole("button", { name: "Save changes" }));

    pressEscape();

    expect(onClose).not.toHaveBeenCalled();
    expect(discardQuestion()).not.toBeInTheDocument();
    resolve(null);
    await vi.waitFor(() =>
      expect(editForm().getByRole("button", { name: "Save changes" })).toBeEnabled(),
    );
  });

  it("keeps the values and says what is wrong when saving fails", async () => {
    renderDialog({ onSave: failWith({ kind: "storage", message: "The disk is full." }) });
    const note = editForm().getByRole("textbox", { name: "Note" });
    await userEvent.type(note, "!");

    await userEvent.click(editForm().getByRole("button", { name: "Save changes" }));

    expect(editForm().getByRole("alert")).toHaveTextContent("Not saved. The disk is full.");
    expect(note).toHaveValue("Lunch with Sam!");
  });

  it("shows the same messages as a new entry for invalid values", async () => {
    const message = "Enter an amount.";
    renderDialog({
      onSave: failWith({ kind: "validation", fields: [{ field: "amount", message }] }),
    });
    const amount = editForm().getByRole("textbox", { name: "Amount" });
    await userEvent.clear(amount);

    await userEvent.click(editForm().getByRole("button", { name: "Save changes" }));

    expect(editForm().getByRole("alert")).toHaveTextContent(message);
    expect(amount).toHaveFocus();
  });

  describe("cancelling", () => {
    it.each([
      ["the button", () => userEvent.click(editForm().getByRole("button", { name: "Cancel" }))],
      ["Escape", async () => pressEscape()],
    ])("closes at once with %s when nothing changed", async (_, cancel) => {
      const { onClose } = renderDialog();

      await cancel();

      expect(onClose).toHaveBeenCalledOnce();
      expect(discardQuestion()).not.toBeInTheDocument();
    });

    it("closes at once when a change was undone", async () => {
      const { onClose } = renderDialog();
      await userEvent.type(editForm().getByRole("textbox", { name: "Note" }), "!{Backspace}");

      pressEscape();

      expect(onClose).toHaveBeenCalledOnce();
    });

    it.each([
      [
        "the type",
        () => userEvent.click(editForm().getByRole("radio", { name: "Income" })),
      ],
      [
        "the amount",
        () => userEvent.type(editForm().getByRole("textbox", { name: "Amount" }), "{Backspace}"),
      ],
      [
        "the category",
        () =>
          userEvent.selectOptions(
            editForm().getByRole("combobox", { name: "Category" }),
            "Transport",
          ),
      ],
      [
        "the account",
        () =>
          userEvent.selectOptions(
            editForm().getByRole("combobox", { name: "Account" }),
            "GCash (₱900.00)",
          ),
      ],
      ["the note", () => userEvent.type(editForm().getByRole("textbox", { name: "Note" }), "!")],
      ["the date", () => userEvent.clear(editForm().getByLabelText("Date"))],
      [
        "the date and time",
        () => userEvent.click(editForm().getByRole("button", { name: "Clear date and time" })),
      ],
    ])("asks first when %s changed", async (_, change) => {
      const { onClose } = renderDialog();
      await change();

      pressEscape();

      expect(discardQuestion()).toBeVisible();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("keeps the changes when the user goes back to editing", async () => {
      const { onClose } = renderDialog();
      const note = editForm().getByRole("textbox", { name: "Note" });
      await userEvent.type(note, "!");
      pressEscape();

      await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));

      expect(discardQuestion()).not.toBeInTheDocument();
      expect(note).toHaveValue("Lunch with Sam!");
      expect(note).toHaveFocus();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("goes back to editing when Escape is pressed again", async () => {
      const { onClose } = renderDialog();
      await userEvent.type(editForm().getByRole("textbox", { name: "Note" }), "!");
      pressEscape();

      pressEscape();

      expect(discardQuestion()).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("closes without saving when the user discards the changes", async () => {
      const onSave = vi.fn(async () => null);
      const { onClose } = renderDialog({ onSave });
      await userEvent.type(editForm().getByRole("textbox", { name: "Note" }), "!");
      pressEscape();

      await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

      expect(onClose).toHaveBeenCalledOnce();
      expect(onSave).not.toHaveBeenCalled();
    });
  });

  describe("for a transfer", () => {
    const topUp: EditableEntry = {
      ...lunch,
      entryType: "transfer",
      category: null,
      accountId: 2,
      toAccountId: 1,
    };

    it("is titled Edit transfer, and says what happens to it when changes are discarded", async () => {
      const { onClose } = renderDialog({ entry: topUp });
      const form = within(screen.getByRole("dialog", { name: "Edit transfer" }));
      await userEvent.selectOptions(
        form.getByRole("combobox", { name: "To" }),
        "GCash (₱900.00)",
      );

      pressEscape();

      expect(discardQuestion()).toHaveTextContent(
        "The transfer will stay as it was before you opened it.",
      );
      expect(onClose).not.toHaveBeenCalled();
    });

    it("closes at once when nothing changed", () => {
      const { onClose } = renderDialog({ entry: topUp });

      pressEscape();

      expect(onClose).toHaveBeenCalledOnce();
    });

    it("keeps the title of a new entry, whatever its type", async () => {
      renderDialog({ entry: undefined });

      await userEvent.click(screen.getByRole("radio", { name: "Transfer" }));
      expect(screen.getByRole("dialog", { name: "New entry" })).toBeVisible();

      pressEscape();
      expect(discardQuestion()).toHaveTextContent("The new transfer will not be saved.");
    });
  });

  describe("for a new entry", () => {
    function newForm() {
      return within(screen.getByRole("dialog", { name: "New entry" }));
    }

    it("starts empty, on expense", () => {
      renderDialog({ entry: undefined });

      expect(newForm().getByRole("radio", { name: "Expense" })).toBeChecked();
      expect(newForm().getByRole("textbox", { name: "Amount" })).toHaveValue("");
      expect(newForm().getByRole("button", { name: "Save expense" })).toBeVisible();
    });

    it("closes at once when only the account was chosen by the form itself", async () => {
      const { onClose } = renderDialog({ entry: undefined, accounts: [WALLET] });
      expect(newForm().getByRole("combobox", { name: "Account" })).toHaveDisplayValue(
        "Wallet (₱200.00)",
      );

      await userEvent.click(newForm().getByRole("button", { name: "Cancel" }));

      expect(onClose).toHaveBeenCalledOnce();
    });

    it("closes at once when nothing was entered", async () => {
      const { onClose } = renderDialog({ entry: undefined });

      await userEvent.click(newForm().getByRole("button", { name: "Cancel" }));

      expect(onClose).toHaveBeenCalledOnce();
    });

    it("asks before losing what was entered", async () => {
      const { onClose } = renderDialog({ entry: undefined });
      await userEvent.type(newForm().getByRole("textbox", { name: "Amount" }), "5");

      pressEscape();

      expect(discardQuestion()).toHaveTextContent("The new entry will not be saved.");
      expect(onClose).not.toHaveBeenCalled();
    });
  });
});
