import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { LoanDueDate } from "../api/types";
import { HOME_CREDIT_DETAILS } from "../test-helpers";
import { DueDateList } from "./DueDateList";

/** Due every day, of which so many are paid. */
function makeDueDates(count: number, paidCount: number): LoanDueDate[] {
  return Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    date: "2027-01-15",
    amountCentavos: 100,
    status: index < paidCount ? "paid" : "unpaid",
  }));
}

/** The numbers of the first and last one on screen, and how many there are. */
function readShown() {
  const [, ...rows] = screen.getAllByRole("row");
  const numbers = rows.map((row) => within(row).getByRole("rowheader").textContent);
  return [numbers[0], numbers.at(-1), numbers.length];
}

const earlierButton = () => screen.queryByRole("button", { name: "Show earlier payments" });
const moreButton = () => screen.queryByRole("button", { name: "Show more payments" });

describe("DueDateList", () => {
  it("is a table with the number, date, amount, and status of each payment", () => {
    const [paid, second, ...others] = HOME_CREDIT_DETAILS.dueDates;
    render(
      <DueDateList
        dueDates={[paid, { ...second, status: "overdue" }, ...others] as LoanDueDate[]}
      />,
    );

    const table = within(screen.getByRole("table", { name: "Payments" }));
    expect(table.getAllByRole("columnheader").map(({ textContent }) => textContent)).toEqual([
      "Number",
      "Due date",
      "Amount",
      "Status",
    ]);
    const rows = table.getAllByRole("row");
    expect(rows).toHaveLength(10);
    expect(rows[1]).toHaveTextContent(/^4\s*Jan 15, 2027\s*₱1,500\.00\s*Paid$/);
    expect(rows[2]).toHaveTextContent(/^5\s*Feb 15, 2027\s*₱1,500\.00\s*Overdue$/);
    expect(rows[3]).toHaveTextContent(/^6\s*Mar 15, 2027\s*₱1,500\.00\s*Unpaid$/);
    expect(earlierButton()).not.toBeInTheDocument();
    expect(moreButton()).not.toBeInTheDocument();
  });

  it("does not show anything overdue in red", () => {
    const { container } = render(
      <DueDateList
        dueDates={HOME_CREDIT_DETAILS.dueDates.map((due) => ({ ...due, status: "overdue" }))}
      />,
    );

    expect(container.innerHTML).not.toMatch(/danger|income/);
  });

  it.each([
    [0, ["1", "100", 100]],
    [99, ["1", "100", 100]],
    [100, ["101", "200", 100]],
    [349, ["301", "350", 50]],
    // Everything is paid
    [350, ["1", "100", 100]],
  ])("starts with the 100 that have the earliest unpaid one after %i paid", (paidCount, shown) => {
    render(<DueDateList dueDates={makeDueDates(350, paidCount)} />);

    expect(readShown()).toEqual(shown);
  });

  it("shows 100 more before and after them at a time", async () => {
    render(<DueDateList dueDates={makeDueDates(350, 150)} />);
    expect(readShown()).toEqual(["101", "200", 100]);

    await userEvent.click(earlierButton() as HTMLElement);
    expect(readShown()).toEqual(["1", "200", 200]);
    expect(earlierButton()).not.toBeInTheDocument();
    // The button is gone, so focus is on what it showed
    expect(screen.getByRole("table", { name: "Payments" })).toHaveFocus();

    await userEvent.click(moreButton() as HTMLElement);
    expect(readShown()).toEqual(["1", "300", 300]);
    expect(moreButton()).toHaveFocus();
    await userEvent.click(moreButton() as HTMLElement);
    expect(readShown()).toEqual(["1", "350", 350]);
    expect(moreButton()).not.toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Payments" })).toHaveFocus();
  });
});
