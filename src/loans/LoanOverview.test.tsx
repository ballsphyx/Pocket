import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Loan } from "../api/types";
import { ANA, BEN, HOME_CREDIT } from "../test-helpers";
import { LoanOverview } from "./LoanOverview";

const PAID: Loan = { ...HOME_CREDIT, id: 9, status: "paid", nextDueDate: null, nextPaymentCentavos: null };

function renderOverview(loans: Loan[], onGoToLoans = () => {}) {
  render(<LoanOverview loans={loans} onGoToLoans={onGoToLoans} />);
  return within(screen.getByRole("region", { name: "Loans" }));
}

describe("LoanOverview", () => {
  it("shows the name of a loan with its kind, its earliest unpaid due date, and the amount due then", () => {
    const overview = renderOverview([HOME_CREDIT]);

    expect(overview.getByRole("heading", { level: 2, name: "Loans" })).toBeVisible();
    expect(overview.getByRole("heading", { level: 3, name: "Home Credit" })).toBeVisible();
    expect(overview.getByRole("listitem")).toHaveTextContent(
      /^Home Credit\s*₱1,500\.00\s*Due Jan 15, 2027 · Installment · You owe$/,
    );
  });

  it("says when a loan is overdue, but not in red", () => {
    const overview = renderOverview([{ ...HOME_CREDIT, status: "overdue" }]);

    expect(overview.getByText("Overdue")).toBeVisible();
    expect(overview.getByText("Overdue")).not.toHaveClass("text-danger");
  });

  it("shows what is left of a loan without a due date, and who owes it", () => {
    const overview = renderOverview([ANA, BEN]);

    const [ana, ben] = overview.getAllByRole("listitem");
    expect(ana).toHaveTextContent(/^Ana\s*₱2,000\.00 left\s*No due date · Borrowed · You owe$/);
    expect(ben).toHaveTextContent(/^Ben\s*₱500\.00 left\s*No due date · Lent · Owed to you$/);
  });

  it("shows every loan that is not paid, of any kind and in the given order", () => {
    const due = [7, 3, 8, 6, 5].map((id) => ({ ...HOME_CREDIT, id: id + 10, name: `Loan ${id}` }));
    const overview = renderOverview([...due, ANA, BEN, PAID]);

    expect(overview.getAllByRole("heading", { level: 3 }).map((name) => name.textContent)).toEqual([
      "Loan 7",
      "Loan 3",
      "Loan 8",
      "Loan 6",
      "Loan 5",
      "Ana",
      "Ben",
    ]);
  });

  it.each([
    ["a loan is not paid", [HOME_CREDIT], null, "See all loans"],
    ["every loan is paid", [PAID], "All your loans are paid.", "See all loans"],
    [
      "there are no loans",
      [],
      "You have no loans yet. Add one on the Loans page.",
      "Go to Loans",
    ],
  ])("has only a quiet button to the Loans page when %s", async (_, loans, message, name) => {
    const onGoToLoans = vi.fn();
    const overview = renderOverview(loans, onGoToLoans);

    if (message !== null) {
      expect(overview.getByText(message)).toBeVisible();
      expect(overview.queryByRole("list")).not.toBeInTheDocument();
    }
    const button = overview.getByRole("button");
    expect(button).toHaveAccessibleName(name);
    expect(button).not.toHaveClass("bg-accent");
    await userEvent.click(button);

    expect(onGoToLoans).toHaveBeenCalledOnce();
  });
});
