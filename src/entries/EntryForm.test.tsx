import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { CommandError } from "../api/types";
import { EntryForm } from "./EntryForm";

const saved = async () => null;

function renderForm(onSave: Parameters<typeof EntryForm>[0]["onSave"] = saved) {
  render(<EntryForm categories={categories} onSave={onSave} />);
  return {
    amount: screen.getByRole("textbox", { name: "Amount" }),
    category: screen.getByRole("combobox", { name: "Category" }),
    note: screen.getByRole("textbox", { name: "Note" }),
    save: screen.getByRole("button", { name: "Save expense" }),
  };
}

function failWith(error: CommandError) {
  return vi.fn(async () => error);
}

describe("EntryForm", () => {
  it("marks only the amount and category as required", () => {
    const { amount, category, note } = renderForm();

    expect(amount).toBeRequired();
    expect(category).toBeRequired();
    expect(note).not.toBeRequired();
  });

  it("offers the expense categories in order", () => {
    const { category } = renderForm();

    expect(
      within(category)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Choose a category", ...categories.expense.map(({ label }) => label)]);
  });

  it("sends the values as shown", async () => {
    const onSave = vi.fn(saved);
    const { amount, category, note, save } = renderForm(onSave);

    await userEvent.type(amount, "2000.5");
    await userEvent.selectOptions(category, "Food");
    await userEvent.type(note, "Lunch with Sam");
    await userEvent.click(save);

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      entryType: "expense",
      amount: "2,000.5",
      category: "food",
      note: "Lunch with Sam",
      date: "",
      time: "",
    });
  });

  it("can be saved with Enter", async () => {
    const onSave = vi.fn(saved);
    const { amount } = renderForm(onSave);

    await userEvent.type(amount, "5{Enter}");

    expect(onSave).toHaveBeenCalledOnce();
  });

  it("is emptied after saving, ready for the next amount", async () => {
    const { amount, category, note, save } = renderForm();
    await userEvent.type(amount, "5");
    await userEvent.selectOptions(category, "Food");
    await userEvent.type(note, "Rice");

    await userEvent.click(save);

    expect(amount).toHaveValue("");
    expect(category).toHaveDisplayValue("Choose a category");
    expect(note).toHaveValue("");
    expect(amount).toHaveFocus();
  });

  it("shows each error beside its field, keeps the values, and moves to the first", async () => {
    const { amount, category, note, save } = renderForm(
      failWith({
        kind: "validation",
        fields: [
          { field: "category", message: "Choose a category." },
          { field: "note", message: "Shorten the note." },
        ],
      }),
    );
    await userEvent.type(amount, "5");
    await userEvent.type(note, "Rice");

    await userEvent.click(save);

    expect(amount).toBeValid();
    expect(category).toHaveAccessibleDescription("Choose a category.");
    expect(note).toHaveAccessibleDescription("Up to 500 characters. Shorten the note.");
    expect(category).toHaveFocus();
    expect(amount).toHaveValue("5");
    expect(note).toHaveValue("Rice");
  });

  it("removes a field's error once the field changes", async () => {
    const { amount, category, save } = renderForm(
      failWith({
        kind: "validation",
        fields: [
          { field: "amount", message: "Enter an amount." },
          { field: "category", message: "Choose a category." },
        ],
      }),
    );
    await userEvent.click(save);

    await userEvent.type(amount, "5");

    expect(amount).toBeValid();
    expect(category).toBeInvalid();
    expect(amount).toHaveFocus();
  });

  it("says that the entry was not saved when storing it fails, and keeps the values", async () => {
    const { amount, note, save } = renderForm(
      failWith({ kind: "storage", message: "The disk is full." }),
    );
    await userEvent.type(amount, "5");
    await userEvent.type(note, "Rice");

    await userEvent.click(save);

    expect(screen.getByRole("alert")).toHaveTextContent("Not saved. The disk is full.");
    expect(amount).toHaveValue("5");
    expect(note).toHaveValue("Rice");
    expect(save).toHaveFocus();
  });

  it("removes the old messages when saving again", async () => {
    const onSave = vi
      .fn<Parameters<typeof EntryForm>[0]["onSave"]>()
      .mockResolvedValueOnce({ kind: "storage", message: "The disk is full." })
      .mockResolvedValueOnce(null);
    const { save } = renderForm(onSave);

    await userEvent.click(save);
    await userEvent.click(save);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains a refused paste beside the amount", async () => {
    const { amount } = renderForm();

    await userEvent.click(amount);
    await userEvent.paste("20,00");

    expect(amount).toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent("could not be pasted");
  });

  it("saves only once while a save is in progress", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const onSave = vi.fn(() => promise);
    const { amount, save } = renderForm(onSave);

    await userEvent.type(amount, "5{Enter}{Enter}");
    await userEvent.click(save);

    expect(onSave).toHaveBeenCalledOnce();
    expect(save).toBeDisabled();
    resolve(null);
    await vi.waitFor(() => expect(save).toBeEnabled());
  });

  describe("switching the entry type", () => {
    it("starts on expense", () => {
      renderForm();

      const types = within(screen.getByRole("group", { name: "Type" })).getAllByRole("radio");
      expect(types.map((type) => type.getAttribute("value"))).toEqual(["expense", "income"]);
      expect(screen.getByRole("radio", { name: "Expense" })).toBeChecked();
    });

    it("offers the matching categories, clears the category, and keeps the other values", async () => {
      const { amount, category, note } = renderForm();
      await userEvent.type(amount, "2000");
      await userEvent.selectOptions(category, "Food");
      await userEvent.type(note, "December pay");

      await userEvent.click(screen.getByRole("radio", { name: "Income" }));

      expect(
        within(category)
          .getAllByRole("option")
          .map((option) => option.textContent),
      ).toEqual(["Choose a category", ...categories.income.map(({ label }) => label)]);
      expect(category).toHaveDisplayValue("Choose a category");
      expect(amount).toHaveValue("2,000");
      expect(note).toHaveValue("December pay");
    });

    it("clears a category that both types have", async () => {
      const { category } = renderForm();
      await userEvent.selectOptions(category, "Other");

      await userEvent.click(screen.getByRole("radio", { name: "Income" }));

      expect(category).toHaveDisplayValue("Choose a category");
    });

    it("works with the keyboard", async () => {
      renderForm();

      await userEvent.tab();
      expect(screen.getByRole("radio", { name: "Expense" })).toHaveFocus();
      await userEvent.keyboard("{ArrowRight}");

      expect(screen.getByRole("radio", { name: "Income" })).toBeChecked();
    });

    it("saves income, then returns to expense", async () => {
      const onSave = vi.fn(saved);
      const { amount, category } = renderForm(onSave);
      await userEvent.click(screen.getByRole("radio", { name: "Income" }));
      await userEvent.type(amount, "2000");
      await userEvent.selectOptions(category, "Salary");

      await userEvent.click(screen.getByRole("button", { name: "Save income" }));

      expect(onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ entryType: "income", amount: "2,000", category: "salary" }),
      );
      expect(screen.getByRole("radio", { name: "Expense" })).toBeChecked();
    });
  });

  describe("the date and time", () => {
    it("is optional and says what happens without it", () => {
      renderForm();

      for (const name of ["Date", "Time"]) {
        const field = screen.getByLabelText(name);
        expect(field).not.toBeRequired();
        expect(field).toHaveAccessibleDescription("Leave both empty to use the time of saving.");
      }
    });

    it("is sent with the other values, then emptied", async () => {
      const onSave = vi.fn(saved);
      const { save } = renderForm(onSave);
      await userEvent.type(screen.getByLabelText("Date"), "2026-12-22");
      await userEvent.type(screen.getByLabelText("Time"), "18:30");

      await userEvent.click(save);

      expect(onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ date: "2026-12-22", time: "18:30" }),
      );
      expect(screen.getByLabelText("Date")).toHaveValue("");
      expect(screen.getByLabelText("Time")).toHaveValue("");
    });

    it("is kept when the entry type changes or saving fails", async () => {
      const { save } = renderForm(failWith({ kind: "storage", message: "The disk is full." }));
      await userEvent.type(screen.getByLabelText("Date"), "2026-12-22");
      await userEvent.type(screen.getByLabelText("Time"), "18:30");

      await userEvent.click(screen.getByRole("radio", { name: "Income" }));
      await userEvent.click(save);

      expect(screen.getByLabelText("Date")).toHaveValue("2026-12-22");
      expect(screen.getByLabelText("Time")).toHaveValue("18:30");
    });

    it("moves to the date when it is invalid, until it changes", async () => {
      const message = "The date and time cannot be in the future.";
      const { save } = renderForm(
        failWith({ kind: "validation", fields: [{ field: "dateTime", message }] }),
      );

      await userEvent.click(save);
      expect(screen.getByRole("alert")).toHaveTextContent(message);
      expect(screen.getByLabelText("Date")).toHaveFocus();

      await userEvent.type(screen.getByLabelText("Date"), "2026-12-22");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });
});
