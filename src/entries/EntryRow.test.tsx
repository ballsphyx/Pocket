import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Entry, IncomeOrExpense, LoanEntry, Transfer } from "../api/types";
import { ADJUSTMENT, LOAN_PAYMENT } from "../test-helpers";
import { EntryRow } from "./EntryRow";

const expense: IncomeOrExpense = {
  id: 7,
  entryType: "expense",
  amountCentavos: 125_050,
  category: "food",
  accountId: 1,
  toAccountId: null,
  loanId: null,
  note: "Lunch with Sam",
  occurredAt: "2026-12-23T18:30",
};

const transfer: Transfer = {
  id: 9,
  entryType: "transfer",
  amountCentavos: 100_000,
  category: null,
  accountId: 2,
  toAccountId: 1,
  loanId: null,
  note: "For the week",
  occurredAt: "2026-12-23T18:30",
};

function renderRow(entry: Entry, { onEdit = vi.fn(), onDelete = vi.fn() } = {}) {
  render(
    <ul>
      <EntryRow entry={entry} categories={categories} accountName="Wallet" onEdit={onEdit} onDelete={onDelete} />
    </ul>,
  );
  return screen.getByRole("listitem");
}

describe("EntryRow", () => {
  it("has no buttons when it is given no actions", () => {
    render(
      <ul>
        <EntryRow entry={expense} categories={categories} accountName="Wallet" />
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
        <EntryRow entry={{ ...expense, note }} categories={categories} accountName="Wallet" isNoteShortened />
      </ul>,
    );

    expect(screen.getByText(note)).toHaveClass("line-clamp-2");
  });

  it("shows the type, amount, category, account, date and time, and note", () => {
    const row = renderRow(expense);

    for (const text of [
      "Expense",
      "₱1,250.50",
      "Food",
      "Wallet",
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

  it("shows the whole name of the account, which can wrap", () => {
    const name = "Pinakanakakapagpabagabag".repeat(2);
    render(
      <ul>
        <EntryRow entry={expense} categories={categories} accountName={name} />
      </ul>,
    );

    expect(screen.getByText(name, { exact: false })).toHaveClass("wrap-anywhere");
  });

  it("keeps the line breaks in a note", () => {
    renderRow({ ...expense, note: "Rice\nFish" });

    expect(screen.getByText(/Rice/)).toHaveClass("whitespace-pre-line");
  });

  it("has edit and delete buttons that say which entry they are for", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    renderRow(expense, { onEdit, onDelete });
    const details = "Expense of ₱1,250.50, Food, Wallet, Dec 23, 2026, 6:30 PM";

    await userEvent.click(screen.getByRole("button", { name: `Edit ${details}` }));
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(expense);
    expect(onDelete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: `Delete ${details}` }));
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(expense);
  });

  describe("for a transfer", () => {
    function renderTransfer(props: Partial<Parameters<typeof EntryRow>[0]> = {}) {
      render(
        <ul>
          <EntryRow
            entry={transfer}
            categories={categories}
            accountName="GCash"
            toAccountName="Wallet"
            {...props}
          />
        </ul>,
      );
      return screen.getByRole("listitem");
    }

    it("says that it is one, and shows its amount, both accounts, date and time, and note", () => {
      const row = renderTransfer();

      for (const text of ["Transfer", "₱1,000.00", "Dec 23, 2026, 6:30 PM", "For the week"]) {
        expect(row).toHaveTextContent(text);
      }
      expect(screen.getByText(/GCash → Wallet/)).toHaveAttribute("aria-hidden", "true");
      expect(screen.getByText("From GCash to Wallet")).toHaveClass("sr-only");
    });

    it("has its own icon, and an amount without a sign or color", () => {
      const readIcon = () => screen.getByRole("listitem").querySelector("path")?.getAttribute("d");
      const { unmount } = render(
        <ul>
          <EntryRow entry={expense} categories={categories} accountName="GCash" />
        </ul>,
      );
      const expenseIcon = readIcon();
      unmount();

      renderTransfer();

      expect(readIcon()).not.toBe(expenseIcon);
      const amount = screen.getByText(/₱1,000\.00/).closest("p");
      expect(amount).toHaveTextContent(/^Transfer ₱1,000\.00$/);
      expect(amount).not.toHaveClass("text-income");
      expect(amount).not.toHaveClass("text-danger");
    });

    it("shortens its note only when it is told to", () => {
      renderTransfer();
      expect(screen.getByText("For the week")).not.toHaveClass("line-clamp-2");
    });

    it("shortens its note at home, as for entries", () => {
      renderTransfer({ isNoteShortened: true });
      expect(screen.getByText("For the week")).toHaveClass("line-clamp-2");
    });

    it("has edit and delete buttons that say which transfer they are for", async () => {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      renderTransfer({ onEdit, onDelete });
      const details = "Transfer of ₱1,000.00, from GCash to Wallet, Dec 23, 2026, 6:30 PM";

      await userEvent.click(screen.getByRole("button", { name: `Edit ${details}` }));
      await userEvent.click(screen.getByRole("button", { name: `Delete ${details}` }));

      expect(onEdit).toHaveBeenCalledExactlyOnceWith(transfer);
      expect(onDelete).toHaveBeenCalledExactlyOnceWith(transfer);
    });
  });

  describe("for a balance adjustment", () => {
    it.each([
      [-15_000, "-₱150.00"],
      [15_000, "+₱150.00"],
    ])("shows the account and a difference of %i with its sign, but no color", (amountCentavos, difference) => {
      const row = renderRow({ ...ADJUSTMENT, amountCentavos });

      expect(screen.getByText("Wallet")).toHaveClass("wrap-anywhere");
      const amount = screen.getByText(new RegExp(difference.replace("+", "\\+"))).closest("p");
      expect(amount).toHaveTextContent(`Balance adjustment ${difference}`);
      expect(amount).toHaveClass("text-ink");
      expect(row).toHaveTextContent("Dec 23, 2026, 6:30 PM");
      // The name of the account is not repeated beside the date
      expect(screen.getAllByText(/Wallet/)).toHaveLength(1);
    });

    it("has its own icon", () => {
      const icons = [expense, { ...expense, entryType: "income" } as const, transfer, ADJUSTMENT].map(
        (entry) => {
          const { container, unmount } = render(
            <ul>
              <EntryRow entry={entry} categories={categories} accountName="Wallet" />
            </ul>,
          );
          const icon = container.querySelector("path")?.getAttribute("d");
          unmount();
          return icon;
        },
      );

      expect(new Set(icons).size).toBe(4);
    });

    it("can be deleted but not edited, even when editing is offered", async () => {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      renderRow(ADJUSTMENT, { onEdit, onDelete });

      expect(screen.queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", {
          name: "Delete Balance adjustment of -₱150.00, Wallet, Dec 23, 2026, 6:30 PM",
        }),
      );

      expect(onDelete).toHaveBeenCalledExactlyOnceWith(ADJUSTMENT);
      expect(onEdit).not.toHaveBeenCalled();
    });
  });

  describe("for money of a loan", () => {
    function renderLoanEntry(entryType: LoanEntry["entryType"]) {
      const { container } = render(
        <ul>
          <EntryRow
            entry={{ ...LOAN_PAYMENT, entryType }}
            categories={categories}
            accountName="Wallet"
            loanName="Home Credit"
            onEdit={vi.fn()}
            onDelete={vi.fn()}
          />
        </ul>,
      );
      return container.querySelector("path")?.getAttribute("d");
    }

    it.each([
      ["borrowing", "Borrowed +₱1,500.00"],
      ["lending", "Lent -₱1,500.00"],
      ["payment", "Loan payment -₱1,500.00"],
      ["repayment", "Paid back +₱1,500.00"],
    ] as const)("says what a %s is, with the sign of its amount but no color", (entryType, text) => {
      renderLoanEntry(entryType);

      const amount = screen.getByText(/₱1,500\.00/).closest("p");
      expect(amount).toHaveTextContent(text);
      expect(amount).toHaveClass("text-ink");
      expect(screen.getByText("Home Credit")).toHaveClass("wrap-anywhere");
    });

    it("shows its account and its date without a time", () => {
      renderLoanEntry("payment");

      expect(screen.getByText(/Wallet ·/)).toHaveTextContent("Wallet · Dec 23, 2026");
      expect(screen.getByRole("listitem")).not.toHaveTextContent("PM");
    });

    it("has no actions, because it can only be changed with its loan", () => {
      renderLoanEntry("payment");

      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("has an icon that shows whether the money comes or goes", () => {
      expect(renderLoanEntry("borrowing")).toBe(renderLoanEntry("repayment"));
      expect(renderLoanEntry("lending")).toBe(renderLoanEntry("payment"));
      expect(renderLoanEntry("payment")).not.toBe(renderLoanEntry("borrowing"));
    });
  });
});
