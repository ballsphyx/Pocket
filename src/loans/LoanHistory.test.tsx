import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { LoanEntry } from "../api/types";
import { ANA, BEN, GCASH, HOME_CREDIT, LOAN_PAYMENT, WALLET } from "../test-helpers";
import { LoanHistory } from "./LoanHistory";

const NOTHING = "Nothing has been recorded yet.";

function renderHistory(props: Partial<Parameters<typeof LoanHistory>[0]> = {}) {
  render(
    <LoanHistory
      loan={HOME_CREDIT}
      history={[]}
      accounts={[WALLET, GCASH]}
      onDelete={() => {}}
      {...props}
    />,
  );
}

const rows = () => screen.queryAllByRole("listitem");

describe("LoanHistory", () => {
  it("has everything recorded with its amount, account, and date, in the given order", () => {
    const borrowing: LoanEntry = {
      ...LOAN_PAYMENT,
      id: 11,
      entryType: "borrowing",
      amountCentavos: 300_000,
      accountId: GCASH.id,
      occurredAt: "2026-12-20T09:15",
    };
    renderHistory({ loan: ANA, history: [LOAN_PAYMENT, borrowing] });

    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toHaveTextContent(/Loan payment\s*-₱1,500\.00\s*Wallet · Dec 23, 2026/);
    expect(rows()[1]).toHaveTextContent(/Borrowed\s*\+₱3,000\.00\s*GCash · Dec 20, 2026/);
    // Users only choose the day
    expect(screen.queryByText(/PM|AM/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Did not change/)).not.toBeInTheDocument();
  });

  it.each([
    [{ ...ANA, changedBalance: false }, /Borrowed\s*₱3,000\.00\s*GCash · Dec 20, 2026/],
    [BEN, /Lent\s*₱500\.00\s*Wallet · Dec 20, 2026/],
  ])("ends with borrowing or lending that did not change a balance, and says so", (loan, text) => {
    renderHistory({ loan, history: [LOAN_PAYMENT] });

    expect(rows()).toHaveLength(2);
    expect(rows()[1]).toHaveTextContent(text);
    expect(rows()[1]).toHaveTextContent("Did not change the balance");
    expect(screen.queryByText(NOTHING)).not.toBeInTheDocument();
  });

  it("lets users delete payments, but neither edit them nor delete anything else", async () => {
    const onDelete = vi.fn();
    const payments = (["payment", "repayment"] as const).map((entryType, index) => ({
      ...LOAN_PAYMENT,
      id: index + 20,
      entryType,
    }));
    const origins = (["borrowing", "lending"] as const).map((entryType, index) => ({
      ...LOAN_PAYMENT,
      id: index + 30,
      entryType,
    }));
    renderHistory({ loan: BEN, history: [...payments, ...origins], onDelete });

    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Delete Loan payment of -₱1,500.00, Wallet, Dec 23, 2026",
      "Delete Paid back of +₱1,500.00, Wallet, Dec 23, 2026",
    ]);
    await userEvent.hover(buttons[1] as HTMLElement);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Delete");
    await userEvent.click(buttons[1] as HTMLElement);
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(payments[1]);
  });

  it("says when nothing was recorded", () => {
    renderHistory();

    expect(screen.getByText(NOTHING)).toBeVisible();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("shows 100 at first and 100 more at a time", async () => {
    const history = Array.from({ length: 200 }, (_, index) => ({ ...LOAN_PAYMENT, id: index + 1 }));
    renderHistory({ loan: BEN, history });
    const moreButton = () => screen.queryByRole("button", { name: "Show more history" });

    expect(rows()).toHaveLength(100);
    await userEvent.click(moreButton() as HTMLElement);
    expect(rows()).toHaveLength(200);
    // Lending it is the last one
    expect(screen.queryByText(/Did not change/)).not.toBeInTheDocument();
    await userEvent.click(moreButton() as HTMLElement);

    expect(rows()).toHaveLength(201);
    expect(moreButton()).not.toBeInTheDocument();
    expect(screen.getByRole("list")).toHaveFocus();
  });
});
