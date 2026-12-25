import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { ANA, BEN, HOME_CREDIT, pressEscape, WALLET } from "../test-helpers";
import { PaymentFormDialog } from "./PaymentFormDialog";

function renderDialog(props: Partial<Parameters<typeof PaymentFormDialog>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <PaymentFormDialog
      loan={HOME_CREDIT}
      accounts={[WALLET]}
      openedOn="2026-12-24"
      onSave={async () => null}
      onGoToAccounts={() => {}}
      onClose={onClose}
      fallbackFocus={createRef()}
      {...props}
    />,
  );
  return { onClose };
}

describe("PaymentFormDialog", () => {
  it.each([
    [HOME_CREDIT, "Record payment"],
    [ANA, "Record payment"],
    [BEN, "Record money received"],
  ])("is named after what is recorded, and starts on its first field", (loan, title) => {
    renderDialog({ loan });

    const dialog = within(screen.getByRole("dialog", { name: title }));
    const [firstField] = [...dialog.queryAllByRole("textbox"), ...dialog.getAllByRole("combobox")];
    expect(firstField).toHaveFocus();
  });

  it("is described by what is paid, because focus starts below that", () => {
    renderDialog();

    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      "Home Credit · 4 of 12 ₱1,500.00 due Jan 15, 2027",
    );
  });

  it("closes at once when nothing was changed", () => {
    const { onClose } = renderDialog();

    pressEscape();

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("asks before losing what was entered", async () => {
    const { onClose } = renderDialog({ loan: ANA });
    await userEvent.type(screen.getByRole("textbox", { name: "Amount" }), "5");

    pressEscape();

    expect(screen.getByRole("dialog", { name: "Discard your changes?" })).toHaveTextContent(
      "The payment will not be saved.",
    );
    expect(onClose).not.toHaveBeenCalled();
  });
});
