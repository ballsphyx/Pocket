import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Entry } from "../api/types";
import { EntryList } from "./EntryList";

function createExpense(id: number, note: string): Entry {
  return {
    id,
    entryType: "expense",
    amountCentavos: 1250,
    category: "food",
    note,
    occurredAt: "2026-12-23T18:30",
  };
}

function renderList(props: Partial<Parameters<typeof EntryList>[0]>) {
  render(
    <EntryList
      entries={[]}
      hasMore={false}
      categories={categories}
      onShowMore={() => {}}
      onEdit={() => {}}
      onDelete={() => {}}
      {...props}
    />,
  );
}

describe("EntryList", () => {
  it("shows entries in the order given", () => {
    renderList({ entries: [createExpense(2, "Second"), createExpense(1, "First")] });

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Second");
    expect(rows[1]).toHaveTextContent("First");
  });

  it("invites the user to log a first entry when there are none", () => {
    renderList({ entries: [] });

    expect(screen.getByText(/log your first entry/i)).toBeVisible();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("offers more entries only when there are more", async () => {
    const onShowMore = vi.fn();
    renderList({ entries: [createExpense(1, "")], hasMore: true, onShowMore });

    await userEvent.click(screen.getByRole("button", { name: "Show more" }));

    expect(onShowMore).toHaveBeenCalledOnce();
  });

  it("does not offer more entries when all are shown", () => {
    renderList({ entries: [createExpense(1, "")], hasMore: false });

    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });
});
