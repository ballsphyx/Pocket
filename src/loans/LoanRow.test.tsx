import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Loan } from "../api/types";
import { ANA, BEN, HOME_CREDIT } from "../test-helpers";
import { LoanRow } from "./LoanRow";

const PAID: Loan = {
  ...HOME_CREDIT,
  paidCount: 12,
  paidCentavos: 1_800_000,
  leftCentavos: 0,
  status: "paid",
  nextDueDate: null,
  nextPaymentCentavos: null,
};

function renderRow(loan: Loan, props: Partial<Parameters<typeof LoanRow>[0]> = {}) {
  render(
    <ul>
      <LoanRow loan={loan} onOpen={() => {}} onPay={() => {}} onEdit={() => {}} onDelete={() => {}} {...props} />
    </ul>,
  );
  return screen.getByRole("listitem");
}

describe("LoanRow", () => {
  it.each([
    [
      "an installment loan",
      HOME_CREDIT,
      ["Installment · You owe", "Due Jan 15, 2027", "3/12 paid", "₱18,000.00 total"],
    ],
    [
      "a borrowed loan",
      ANA,
      ["Borrowed · You owe", "No due date", "₱1,000.00 of ₱3,000.00 paid", "₱3,000.00 total"],
    ],
    [
      "a borrowed loan with a schedule",
      {
        ...ANA,
        paymentCount: 3,
        paidCount: 1,
        interval: "monthly" as const,
        nextDueDate: "2027-02-20",
        nextPaymentCentavos: 100_000,
      },
      ["Borrowed · You owe", "Due Feb 20, 2027", "1/3 paid", "₱3,000.00 total"],
    ],
    [
      "a lent loan",
      BEN,
      ["Lent · Owed to you", "No due date", "₱0.00 of ₱500.00 paid", "₱500.00 total"],
    ],
  ])("shows %s in full", (_, loan, texts) => {
    const row = renderRow(loan);

    expect(screen.getByRole("heading", { level: 3, name: new RegExp(loan.name) })).toBeVisible();
    expect(screen.getByText(loan.name)).toHaveClass("wrap-anywhere");
    for (const text of texts) {
      expect(screen.getByText(text)).toBeVisible();
    }
    expect(row).not.toHaveTextContent(/Overdue|Paid/);
  });

  it("says that a loan is overdue, without red", () => {
    const row = renderRow({ ...HOME_CREDIT, status: "overdue", nextDueDate: "2026-12-15" });

    expect(screen.getByText("Overdue")).toBeVisible();
    expect(screen.getByText("Due Dec 15, 2026")).toBeVisible();
    expect(row.innerHTML).not.toMatch(/danger|income/);
  });

  it("says that a loan is paid, which then has no due date and takes no payments", () => {
    const row = renderRow(PAID);

    expect(screen.getByText("Paid")).toBeVisible();
    expect(screen.getByText("12/12 paid")).toBeVisible();
    expect(row).not.toHaveTextContent(/due/i);
    expect(screen.queryByRole("button", { name: /^Record/ })).not.toBeInTheDocument();
  });

  it.each([
    ["Edit", "onEdit"],
    ["Delete", "onDelete"],
  ])("has a button to %s it, which says so in a tooltip", async (action, handler) => {
    const onPress = vi.fn();
    renderRow(HOME_CREDIT, { [handler]: onPress });
    const button = screen.getByRole("button", { name: `${action} Home Credit, ₱13,500.00 left` });

    await userEvent.hover(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent(action);
    await userEvent.click(button);

    expect(onPress).toHaveBeenCalledExactlyOnceWith(HOME_CREDIT);
  });

  it("opens the details with its whole area, except for its other buttons", async () => {
    const onOpen = vi.fn();
    const onPay = vi.fn();
    const row = renderRow(HOME_CREDIT, { onOpen, onPay });
    const openButton = screen.getByRole("button", { name: "Home Credit, open loan" });

    // Its area is as large as the row, and only the other buttons are above it
    expect(row).toHaveClass("relative");
    expect(openButton).toHaveClass("after:absolute", "after:inset-0");
    expect(screen.getByRole("button", { name: /^Record/ }).closest(".z-10")).not.toBeNull();
    await userEvent.click(openButton);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(HOME_CREDIT);

    await userEvent.click(screen.getByRole("button", { name: /^Record/ }));
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onPay).toHaveBeenCalledOnce();
  });

  it.each([
    [HOME_CREDIT, "Record payment, Home Credit, ₱13,500.00 left"],
    [BEN, "Record money received, Ben, ₱500.00 left"],
  ])("has a button to record a payment that says what it is for", async (loan, name) => {
    const onPay = vi.fn();
    renderRow(loan, { onPay });

    await userEvent.click(screen.getByRole("button", { name }));

    expect(onPay).toHaveBeenCalledExactlyOnceWith(loan);
  });
});
