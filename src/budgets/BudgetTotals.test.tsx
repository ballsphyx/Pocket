import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Budget } from "../api/types";
import { DECEMBER } from "../test-helpers";
import { BudgetTotals } from "./BudgetTotals";

/** The budget when this much is spent, all of it as planned. */
function spend(spentCentavos: number): Budget {
  return {
    ...DECEMBER,
    spentCentavos,
    remainingCentavos: DECEMBER.expectedIncomeCentavos - spentCentavos,
    notPlannedCentavos: 0,
  };
}

function renderTotals(budget: Budget) {
  const { container } = render(<BudgetTotals budget={budget} />);
  return {
    container,
    bar: container.querySelector("[aria-hidden] > *") as HTMLElement,
    listRed: () => [...container.querySelectorAll(".text-danger, .bg-danger")],
  };
}

describe("BudgetTotals", () => {
  it("says what remains, is spent, was not planned, and is received", () => {
    const { bar, listRed } = renderTotals(DECEMBER);

    expect(screen.getByText("Remaining")).toBeVisible();
    expect(screen.getByText("₱12,800.00")).toBeVisible();
    expect(screen.getByText("₱7,200.00 of ₱20,000.00 spent")).toBeVisible();
    expect(screen.getByText("₱500.00 of this was not planned")).toBeVisible();
    expect(screen.getByText("₱15,000.00 of ₱20,000.00 received")).toBeVisible();
    expect(bar).toHaveStyle({ width: "36%" });
    expect(listRed()).toEqual([]);
  });

  it("does not mention what was not planned when there is none", () => {
    renderTotals(spend(100));

    expect(screen.queryByText(/not planned/)).not.toBeInTheDocument();
  });

  it("has an empty bar when nothing is spent", () => {
    const { bar } = renderTotals(spend(0));

    expect(screen.getByText("₱20,000.00")).toBeVisible();
    expect(screen.getByText("₱0.00 of ₱20,000.00 spent")).toBeVisible();
    expect(bar).toHaveStyle({ width: "0%" });
  });

  it("is not over when exactly the expected income is spent", () => {
    const { bar, listRed } = renderTotals(spend(2_000_000));

    expect(screen.getByText("Remaining")).toBeVisible();
    expect(screen.getByText("₱0.00")).toBeVisible();
    expect(bar).toHaveStyle({ width: "100%" });
    expect(listRed()).toEqual([]);
  });

  it("says in words and in red by how much it is over", () => {
    const { bar, listRed } = renderTotals(spend(2_005_000));

    const text = screen.getByText("Over by ₱50.00");
    expect(text).toHaveClass("text-danger");
    expect(screen.queryByText("Remaining")).not.toBeInTheDocument();
    expect(bar).toHaveStyle({ width: "100%" });
    expect(listRed()).toEqual([text, bar]);
  });

  it("shows more income than expected, and never in green", () => {
    const { container } = renderTotals({ ...DECEMBER, receivedCentavos: 2_500_000 });

    expect(screen.getByText("₱25,000.00 of ₱20,000.00 received")).toBeVisible();
    expect(screen.getByText("₱12,800.00")).toBeVisible();
    expect(container.querySelector(".text-income, .bg-income")).toBeNull();
  });
});
