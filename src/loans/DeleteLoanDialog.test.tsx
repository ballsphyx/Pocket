import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CommandError, Loan } from "../api/types";
import { ANA, BEN, GCASH, pressEscape, WALLET } from "../test-helpers";
import { DeleteLoanDialog } from "./DeleteLoanDialog";

function renderDialog(loan: Loan, error: CommandError | null = null) {
  const onClose = vi.fn();
  const onDelete = vi.fn(async () => error);
  render(
    <DeleteLoanDialog
      loan={loan}
      accounts={[WALLET, GCASH]}
      onDelete={onDelete}
      onClose={onClose}
      fallbackFocus={createRef()}
    />,
  );
  return { onClose, onDelete };
}

const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("DeleteLoanDialog", () => {
  it("says which loan it is, and what happens to each account", () => {
    renderDialog({
      ...ANA,
      undoneChanges: [
        { accountId: WALLET.id, centavos: 100_000 },
        { accountId: GCASH.id, centavos: -300_000 },
      ],
    });

    const dialog = screen.getByRole("dialog", { name: "Delete this loan?" });
    expect(dialog).toHaveAccessibleDescription(
      /^Ana Borrowed · You owe Wallet will have ₱1,000\.00 more\. GCash will have ₱3,000\.00 less\. This cannot be undone\.$/,
    );
    expect(screen.getByText("Ana")).toHaveClass("wrap-anywhere");
    expect(screen.getByRole("button", { name: "Keep loan" })).toHaveFocus();
  });

  it("says when no balance changes", () => {
    renderDialog(BEN);

    expect(screen.getByText("No balance will change.")).toBeVisible();
  });

  it("deletes only after the user confirms", async () => {
    const { onDelete, onClose } = renderDialog(ANA);
    await press("Keep loan");
    expect(onClose).toHaveBeenCalledOnce();
    pressEscape();
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onDelete).not.toHaveBeenCalled();

    await press("Delete loan");

    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("stays open and explains a failure", async () => {
    renderDialog(ANA, { kind: "notFound", message: "This loan no longer exists." });

    await press("Delete loan");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Not deleted. This loan no longer exists.",
    );
  });
});
