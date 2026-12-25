import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Entry } from "../api/types";
import { ADJUSTMENT, GCASH, HOME_CREDIT, LOAN_PAYMENT, WALLET } from "../test-helpers";
import { EntryList } from "./EntryList";

function createExpense(id: number, note: string): Entry {
  return {
    id,
    entryType: "expense",
    amountCentavos: 1250,
    category: "food",
    accountId: 1,
    toAccountId: null,
    loanId: null,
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
      accounts={[WALLET, GCASH]}
      loans={[HOME_CREDIT]}
      emptyMessage="There are no entries."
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

  it("shows the account of each entry", () => {
    renderList({
      entries: [{ ...createExpense(2, "Second"), accountId: 2 }, createExpense(1, "First")],
    });

    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("GCash");
    expect(rows[1]).toHaveTextContent("Wallet");
    expect(screen.getByRole("button", { name: /^Edit .*, GCash, / })).toBeVisible();
  });

  it("shows both accounts of a transfer between entries", () => {
    renderList({
      entries: [
        createExpense(3, "Third"),
        {
          id: 2,
          entryType: "transfer",
          amountCentavos: 100_000,
          category: null,
          accountId: 2,
          toAccountId: 1,
          loanId: null,
          note: null,
          occurredAt: "2026-12-23T18:30",
        },
        createExpense(1, "First"),
      ],
    });

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("GCash → Wallet");
  });

  it("shows a balance adjustment between entries, which can only be deleted", () => {
    renderList({
      entries: [
        createExpense(12, "Third"),
        { ...ADJUSTMENT, accountId: 2 },
        createExpense(1, "First"),
      ],
    });

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(/^GCash\s*Balance adjustment -₱150\.00/);
    expect(screen.getAllByRole("button", { name: /^Edit/ })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^Delete/ })).toHaveLength(3);
  });

  it("shows money of a loan with the loan's name, and without actions", () => {
    renderList({
      entries: [createExpense(15, "Third"), LOAN_PAYMENT, createExpense(1, "First")],
    });

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("Home Credit");
    expect(rows[1]).toHaveTextContent("Loan payment -₱1,500.00");
    expect(rows[1]).toHaveTextContent("Wallet · Dec 23, 2026");
    expect(screen.getAllByRole("button", { name: /^Delete/ })).toHaveLength(2);
  });

  it("shows the message of its page when there are no entries", () => {
    renderList({ entries: [], emptyMessage: "Log your first entry." });

    expect(screen.getByText("Log your first entry.")).toBeVisible();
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

  it("only shows entries when it is given no actions", () => {
    render(
      <EntryList
        entries={[createExpense(1, "Lunch")]}
        categories={categories}
        accounts={[WALLET, GCASH]}
        loans={[]}
        emptyMessage="There are no entries."
      />,
    );

    expect(screen.getByText("Lunch")).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shortens every note when it is told to", () => {
    renderList({
      entries: [createExpense(2, "Second"), createExpense(1, "First")],
      areNotesShortened: true,
    });

    for (const note of ["First", "Second"]) {
      expect(screen.getByText(note)).toHaveClass("line-clamp-2");
    }
  });
});
