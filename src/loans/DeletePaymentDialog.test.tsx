import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CommandError, LoanEntry } from "../api/types";
import { GCASH, LOAN_PAYMENT, pressEscape, WALLET } from "../test-helpers";
import { DeletePaymentDialog } from "./DeletePaymentDialog";

function renderDialog(payment: LoanEntry, error: CommandError | null = null) {
  const onClose = vi.fn();
  const onDelete = vi.fn(async () => error);
  render(
    <DeletePaymentDialog
      payment={payment}
      loanName="Home Credit"
      accounts={[WALLET, GCASH]}
      onDelete={onDelete}
      onClose={onClose}
      fallbackFocus={createRef()}
    />,
  );
  return { onClose, onDelete };
}

const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("DeletePaymentDialog", () => {
  it("says which payment it is, and what happens to its account", () => {
    renderDialog(LOAN_PAYMENT);

    const dialog = screen.getByRole("dialog", { name: "Delete this payment?" });
    expect(dialog).toHaveAccessibleDescription(
      /^Loan payment of -₱1,500\.00 Home Credit Wallet Dec 23, 2026 Wallet will have ₱1,500\.00 more\. This cannot be undone\.$/,
    );
    expect(screen.getByRole("button", { name: "Keep payment" })).toHaveFocus();
  });

  it("takes away what was paid back", () => {
    renderDialog({ ...LOAN_PAYMENT, entryType: "repayment", accountId: GCASH.id });

    expect(screen.getByText("Paid back of +₱1,500.00")).toBeVisible();
    expect(screen.getByText("GCash will have ₱1,500.00 less.")).toBeVisible();
  });

  it("deletes only after the user confirms", async () => {
    const { onDelete, onClose } = renderDialog(LOAN_PAYMENT);
    pressEscape();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onDelete).not.toHaveBeenCalled();

    await press("Delete payment");

    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("stays open and explains a failure", async () => {
    renderDialog(LOAN_PAYMENT, { kind: "notFound", message: "This payment no longer exists." });

    await press("Delete payment");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Not deleted. This payment no longer exists.",
    );
  });
});
