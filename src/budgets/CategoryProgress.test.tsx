import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryProgress } from "./CategoryProgress";

function renderFood(spentCentavos: number) {
  const plannedCentavos = 600_000;
  const { container } = render(
    <ul>
      <CategoryProgress
        planned={{
          category: "food",
          label: "Food",
          isLoanDeleted: false,
          plannedCentavos,
          spentCentavos,
          leftCentavos: plannedCentavos - spentCentavos,
        }}
      />
    </ul>,
  );
  return {
    bar: container.querySelector("[aria-hidden] > *") as HTMLElement,
    listRed: () => [...container.querySelectorAll(".text-danger, .bg-danger")],
  };
}

describe("CategoryProgress", () => {
  it.each([
    [0, "₱6,000.00 left", "₱0.00 of ₱6,000.00 spent", "0%"],
    [450_000, "₱1,500.00 left", "₱4,500.00 of ₱6,000.00 spent", "75%"],
    [600_000, "₱0.00 left", "₱6,000.00 of ₱6,000.00 spent", "100%"],
  ])("says what is left when %i centavos are spent, without red", (spent, left, share, width) => {
    const { bar, listRed } = renderFood(spent);

    expect(screen.getByText("Food")).toBeVisible();
    expect(screen.getByText(left)).toBeVisible();
    expect(screen.getByText(share)).toBeVisible();
    expect(bar).toHaveStyle({ width });
    expect(listRed()).toEqual([]);
  });

  it("says in words and in red by how much it is over", () => {
    const { bar, listRed } = renderFood(620_000);

    const text = screen.getByText("Over by ₱200.00");
    expect(text).toHaveClass("text-danger");
    expect(screen.queryByText(/left/)).not.toBeInTheDocument();
    expect(screen.getByText("₱6,200.00 of ₱6,000.00 spent")).toBeVisible();
    expect(bar).toHaveStyle({ width: "100%" });
    expect(listRed()).toEqual([text, bar]);
  });
});
