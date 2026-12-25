import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Loan } from "../api/types";
import { ANA, BEN, GCASH, HOME_CREDIT, HOME_CREDIT_DETAILS, WALLET } from "../test-helpers";
import { LoanDetailsView } from "./LoanDetailsView";

const PAID: Loan = {
  ...HOME_CREDIT_DETAILS.loan,
  paidCount: 12,
  paidCentavos: 1_800_000,
  leftCentavos: 0,
  status: "paid",
  nextDueDate: null,
  nextPaymentCentavos: null,
};

function renderDetails(props: Partial<Parameters<typeof LoanDetailsView>[0]> = {}) {
  render(
    <LoanDetailsView
      details={HOME_CREDIT_DETAILS}
      accounts={[WALLET, GCASH]}
      section={createRef<HTMLElement>()}
      onBack={() => {}}
      onPay={() => {}}
      onEdit={() => {}}
      onDelete={() => {}}
      onDeletePayment={() => {}}
      historySection={createRef<HTMLDivElement>()}
      {...props}
    />,
  );
}

/** What was entered, by its label. */
function readEntered() {
  const labels = screen.getAllByRole("term");
  const values = screen.getAllByRole("definition");
  return Object.fromEntries(
    labels.map((label, index) => [label.textContent, values[index]?.textContent]),
  );
}

describe("LoanDetailsView", () => {
  it("has everything about an installment loan", () => {
    renderDetails();

    const details = within(screen.getByRole("region", { name: "Home Credit" }));
    expect(details.getByRole("heading", { level: 2, name: "Home Credit" })).toHaveClass(
      "wrap-anywhere",
    );
    for (const text of [
      "Installment · You owe",
      "₱12,000.00 left",
      "₱6,000.00 of ₱18,000.00 paid · 4/12 paid",
      "Next: ₱1,500.00 due Feb 15, 2027",
      "3 payments were made before you added this loan.",
    ]) {
      expect(details.getByText(text)).toBeVisible();
    }
    expect(readEntered()).toEqual({
      Bill: "₱1,500.00",
      "Total payments": "12",
      "First due date": "Jan 15, 2027",
      Interval: "Monthly",
    });
    expect(details.getByRole("heading", { level: 3, name: "Payments" })).toBeVisible();
    expect(details.getByRole("table", { name: "Payments" })).toBeVisible();
    expect(details.getByRole("heading", { level: 3, name: "History" })).toBeVisible();
    expect(details.getByRole("listitem")).toHaveTextContent("Loan payment");
  });

  it.each([
    [0, null],
    [1, "1 payment was made before you added this loan."],
  ])("says how many payments were already made, if any: %i", (paidBeforeCount, text) => {
    renderDetails({
      details: { ...HOME_CREDIT_DETAILS, loan: { ...HOME_CREDIT_DETAILS.loan, paidBeforeCount } },
    });

    const found = screen.queryByText(/before you added this loan/);
    expect(found?.textContent ?? null).toBe(text);
  });

  it("has everything about a borrowed loan with a schedule", () => {
    const loan: Loan = {
      ...ANA,
      paymentCount: 3,
      paidCount: 1,
      interval: "weekly",
      nextDueDate: "2027-01-03",
      nextPaymentCentavos: 100_000,
    };
    renderDetails({ details: { ...HOME_CREDIT_DETAILS, loan } });

    expect(screen.getByText("Borrowed · You owe")).toBeVisible();
    expect(screen.getByText("₱1,000.00 of ₱3,000.00 paid · 1/3 paid")).toBeVisible();
    expect(readEntered()).toEqual({
      Amount: "₱3,000.00",
      Account: "GCash",
      "Date borrowed": "Dec 20, 2026",
      "Number of payments": "3",
      "How often": "Weekly",
    });
  });

  it("has everything about a lent loan, without a table of payments", () => {
    renderDetails({ details: { loan: BEN, dueDates: [], history: [] } });

    expect(screen.getByText("Lent · Owed to you")).toBeVisible();
    expect(screen.getByText("₱500.00 left")).toBeVisible();
    expect(screen.getByText("₱0.00 of ₱500.00 paid")).toBeVisible();
    expect(readEntered()).toEqual({
      Amount: "₱500.00",
      Account: "Wallet",
      "Date lent": "Dec 20, 2026",
    });
    expect(screen.queryByText(/^Next:/)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Payments" })).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "History" })).toBeVisible();
  });

  it.each([
    [HOME_CREDIT, "Record payment, Home Credit, ₱13,500.00 left"],
    [BEN, "Record money received, Ben, ₱500.00 left"],
  ])("has recording a payment as its only main action", async (loan, name) => {
    const onPay = vi.fn();
    renderDetails({ details: { loan, dueDates: [], history: [] }, onPay });

    const main = screen.getAllByRole("button").filter((button) => button.matches(".bg-accent"));
    expect(main).toEqual([screen.getByRole("button", { name })]);
    await userEvent.click(main[0] as HTMLElement);
    expect(onPay).toHaveBeenCalledExactlyOnceWith(loan);
  });

  it("says that a loan is overdue, without red", () => {
    renderDetails({ details: { ...HOME_CREDIT_DETAILS, loan: { ...HOME_CREDIT, status: "overdue" } } });

    expect(screen.getByText("Overdue")).toBeVisible();
    expect(screen.getByRole("region").innerHTML).not.toMatch(/danger|text-income/);
  });

  it("says that a loan is paid, which then takes no payments", () => {
    renderDetails({ details: { loan: PAID, dueDates: [], history: [] } });

    expect(screen.getByText("Paid")).toBeVisible();
    expect(screen.getByText("₱0.00 left")).toBeVisible();
    expect(screen.queryByText(/^Next:/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Record/ })).not.toBeInTheDocument();
  });

  it.each([
    ["Edit", "onEdit"],
    ["Delete", "onDelete"],
  ])("has a button to %s it, which says so in a tooltip", async (action, handler) => {
    const onPress = vi.fn();
    renderDetails({ [handler]: onPress });
    const button = screen.getByRole("button", { name: `${action} Home Credit, ₱12,000.00 left` });

    await userEvent.hover(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent(action);
    await userEvent.click(button);

    expect(onPress).toHaveBeenCalledExactlyOnceWith(HOME_CREDIT_DETAILS.loan);
  });

  it("asks to delete a payment of its history", async () => {
    const onDeletePayment = vi.fn();
    renderDetails({ onDeletePayment });

    await userEvent.click(screen.getByRole("button", { name: /^Delete Loan payment/ }));

    expect(onDeletePayment).toHaveBeenCalledExactlyOnceWith(HOME_CREDIT_DETAILS.history[0]);
  });

  it("leads back to the list", async () => {
    const onBack = vi.fn();
    renderDetails({ onBack });

    await userEvent.click(screen.getByRole("button", { name: "Back to loans" }));

    expect(onBack).toHaveBeenCalledOnce();
  });
});
