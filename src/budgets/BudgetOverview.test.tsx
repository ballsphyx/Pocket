import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Budget } from "../api/types";
import { DECEMBER } from "../test-helpers";
import { BudgetOverview } from "./BudgetOverview";

const TRIP: Budget = { ...DECEMBER, id: 2, name: "Christmas trip" };
const JANUARY: Budget = { ...DECEMBER, id: 3, name: "January", status: "upcoming", daysLeft: null };

function renderOverview(budgets: Budget[], onGoToBudgets = () => {}) {
  render(
    <BudgetOverview budgets={budgets} onGoToBudgets={onGoToBudgets} />,
  );
  return within(screen.getByRole("region", { name: "Budget" }));
}

describe("BudgetOverview", () => {
  it("shows only the first budget, with its time and totals", () => {
    const overview = renderOverview([DECEMBER, TRIP, JANUARY]);

    expect(overview.getByRole("heading", { level: 2, name: "Budget" })).toBeVisible();
    expect(overview.getAllByRole("heading", { level: 3 }).map((name) => name.textContent)).toEqual([
      "December",
    ]);
    for (const text of [
      "Dec 1 – Dec 31, 2026",
      "31 days",
      "8 days left",
      "Remaining",
      "₱12,800.00",
      "₱7,200.00 of ₱20,000.00 spent",
      "₱500.00 of this was not planned",
      "₱15,000.00 of ₱20,000.00 received",
    ]) {
      expect(overview.getByText(text)).toBeVisible();
    }
  });

  it("shows the most used categories in the given order, and not the others", () => {
    const planned = (category: string) => ({
      category,
      label: `The ${category}`,
      isLoanDeleted: false,
      plannedCentavos: 100,
      spentCentavos: 50,
      leftCentavos: 50,
    });
    const overview = renderOverview([
      {
        ...DECEMBER,
        plannedExpenses: ["food", "transport", "housing", "health", "loan-3"].map(planned),
        mostUsedCategories: ["loan-3", "food", "health", "transport"],
      },
    ]);

    const items = overview.getAllByRole("listitem");
    expect(items.map((item) => item.querySelector("p")?.textContent)).toEqual([
      "The loan-3",
      "The food",
      "The health",
      "The transport",
    ]);
    expect(items[0]).toHaveTextContent("₱0.50 left");
  });

  it("does not show the total planned, and has only a button that shows all budgets", async () => {
    const onGoToBudgets = vi.fn();
    const overview = renderOverview([DECEMBER], onGoToBudgets);

    expect(overview.queryByText(/^Planned:/)).not.toBeInTheDocument();
    const [button, ...others] = overview.getAllByRole("button");
    expect(others).toEqual([]);
    expect(button).toHaveAccessibleName("See all budgets");
    expect(button).toHaveTextContent("See all");
    expect(button).not.toHaveClass("bg-accent");
    await userEvent.click(button as HTMLElement);

    expect(onGoToBudgets).toHaveBeenCalledOnce();
  });

  it("shortens the name to one line, but not for screen readers", () => {
    const name = "W".repeat(50);
    const overview = renderOverview([{ ...DECEMBER, name }]);

    const heading = overview.getByRole("heading", { level: 3 });
    expect(heading).toHaveClass("truncate");
    expect(heading).toHaveAccessibleName(name);
  });

  it.each([
    ["there are no budgets", []],
    ["none is current", [JANUARY]],
  ])("says so and leads to the Budget page when %s", async (_, budgets) => {
    const onGoToBudgets = vi.fn();
    const overview = renderOverview(budgets, onGoToBudgets);

    expect(
      overview.getByText("You have no budget for today. Add one on the Budget page."),
    ).toBeVisible();
    expect(overview.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
    const [button, ...others] = overview.getAllByRole("button");
    expect(others).toEqual([]);
    expect(button).toHaveAccessibleName("Go to Budget");
    expect(button).not.toHaveClass("bg-accent");
    await userEvent.click(button as HTMLElement);

    expect(onGoToBudgets).toHaveBeenCalledOnce();
  });
});
