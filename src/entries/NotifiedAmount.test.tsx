import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { IncomeOrExpense, Transfer } from "../api/types";
import { ADJUSTMENT, GCASH, WALLET } from "../test-helpers";
import { NotifiedAmount } from "./NotifiedAmount";

const entry: IncomeOrExpense = {
  id: 1,
  entryType: "expense",
  amountCentavos: 1_250,
  category: "food",
  accountId: 1,
  toAccountId: null,
  loanId: null,
  note: null,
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

describe("NotifiedAmount", () => {
  it("shows an expense in red, and says that it is one", () => {
    render(<NotifiedAmount entry={entry} accounts={[WALLET, GCASH]} />);

    expect(screen.getByText("Expense")).toBeVisible();
    expect(screen.getByText("₱12.50")).toHaveClass("text-danger");
  });

  it("shows income in green, and says that it is income", () => {
    render(<NotifiedAmount entry={{ ...entry, entryType: "income" }} accounts={[WALLET, GCASH]} />);

    expect(screen.getByText("Income")).toBeVisible();
    expect(screen.getByText("₱12.50")).toHaveClass("text-income");
  });

  it.each([
    [-15_000, "-₱150.00"],
    [15_000, "+₱150.00"],
  ])("shows a balance adjustment of %i with its sign and account, but no color", (amountCentavos, difference) => {
    const { container } = render(
      <NotifiedAmount entry={{ ...ADJUSTMENT, amountCentavos }} accounts={[WALLET, GCASH]} />,
    );

    expect(container).toHaveTextContent(`Balance adjustment ${difference} Wallet`);
    const amount = screen.getByText(difference);
    expect(amount).not.toHaveClass("text-danger");
    expect(amount).not.toHaveClass("text-income");
  });

  it("shows a transfer without a color, with both accounts", () => {
    const { container } = render(
      <NotifiedAmount entry={transfer} accounts={[WALLET, GCASH]} />,
    );

    expect(container).toHaveTextContent("Transfer ₱1,000.00");
    const amount = screen.getByText("₱1,000.00");
    expect(amount).not.toHaveClass("text-danger");
    expect(amount).not.toHaveClass("text-income");
    expect(screen.getByText("From GCash to Wallet")).toBeInTheDocument();
    expect(screen.getByText(/GCash → Wallet/)).toHaveAttribute("aria-hidden", "true");
  });
});
