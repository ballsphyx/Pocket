import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Entry } from "../api/types";
import { EntryRow } from "./EntryRow";

const expense: Entry = {
  id: 7,
  entryType: "expense",
  amountCentavos: 125_050,
  category: "food",
  note: "Lunch with Sam",
  occurredAt: "2026-12-23T18:30",
};

function renderRow(entry: Entry, { onEdit = vi.fn(), onDelete = vi.fn() } = {}) {
  render(
    <ul>
      <EntryRow entry={entry} categories={categories} onEdit={onEdit} onDelete={onDelete} />
    </ul>,
  );
  return screen.getByRole("listitem");
}

describe("EntryRow", () => {
  it("has no buttons when it is given no actions", () => {
    render(
      <ul>
        <EntryRow entry={expense} categories={categories} />
      </ul>,
    );

    expect(screen.getByRole("listitem")).toHaveTextContent("₱1,250.50");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows notes in full unless it is told to shorten them", () => {
    renderRow(expense);

    expect(screen.getByText("Lunch with Sam")).not.toHaveClass("line-clamp-2");
  });

  it("shortens a note only for the eye, so that screen readers get all of it", () => {
    const note = "A long note about lunch. ".repeat(20).trim();
    render(
      <ul>
        <EntryRow entry={{ ...expense, note }} categories={categories} isNoteShortened />
      </ul>,
    );

    expect(screen.getByText(note)).toHaveClass("line-clamp-2");
  });

  it("shows the type, amount, category, date and time, and note", () => {
    const row = renderRow(expense);

    for (const text of [
      "Expense",
      "₱1,250.50",
      "Food",
      "Dec 23, 2026, 6:30 PM",
      "Lunch with Sam",
    ]) {
      expect(row).toHaveTextContent(text);
    }
  });

  it("says in words that an entry is income", () => {
    const row = renderRow({ ...expense, entryType: "income", category: "salary" });

    expect(row).toHaveTextContent("Income");
    expect(row).toHaveTextContent("Salary");
    expect(row).not.toHaveTextContent("Expense");
  });

  it("keeps the line breaks in a note", () => {
    renderRow({ ...expense, note: "Rice\nFish" });

    expect(screen.getByText(/Rice/)).toHaveClass("whitespace-pre-line");
  });

  it("has edit and delete buttons that say which entry they are for", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    renderRow(expense, { onEdit, onDelete });
    const details = "Expense of ₱1,250.50, Food, Dec 23, 2026, 6:30 PM";

    await userEvent.click(screen.getByRole("button", { name: `Edit ${details}` }));
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(expense);
    expect(onDelete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: `Delete ${details}` }));
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(expense);
  });
});
