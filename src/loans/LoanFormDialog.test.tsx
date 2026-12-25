import { clearMocks } from "@tauri-apps/api/mocks";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockCommands } from "../api/mock-commands";
import { ANA, GCASH, HOME_CREDIT, pressEscape, WALLET } from "../test-helpers";
import { LoanFormDialog } from "./LoanFormDialog";

beforeEach(() => mockCommands());
afterEach(clearMocks);

function renderDialog(props: Partial<Parameters<typeof LoanFormDialog>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <LoanFormDialog
      accounts={[WALLET, GCASH]}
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

const form = () => within(screen.getByRole("dialog", { name: "New loan" }));
const discardQuestion = () => screen.queryByRole("dialog", { name: "Discard your changes?" });
const choose = (name: string) => userEvent.click(form().getByRole("radio", { name }));

describe("LoanFormDialog for a new loan", () => {
  it("starts on the kind of loan", () => {
    renderDialog();

    expect(form().getByRole("radio", { name: "Installment loan" })).toHaveFocus();
  });

  it.each([
    ["the kind", () => choose("Personal loan")],
    ["the name", () => userEvent.type(form().getByRole("textbox", { name: "Store or lender" }), "H")],
    ["the bill", () => userEvent.type(form().getByRole("textbox", { name: "Bill" }), "5")],
    [
      "the number of payments",
      () => userEvent.type(form().getByRole("textbox", { name: "Total payments" }), "5"),
    ],
    [
      "the interval",
      () => userEvent.selectOptions(form().getByRole("combobox", { name: "Interval" }), "Daily"),
    ],
    [
      "the next due date",
      () => userEvent.type(form().getByLabelText(/^Next payment due/), "2027-01-15"),
    ],
  ])("asks before losing %s", async (_, change) => {
    const { onClose } = renderDialog();
    await change();

    pressEscape();

    expect(discardQuestion()).toHaveTextContent("The new loan will not be saved.");
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes at once when nothing was entered, or everything was changed back", async () => {
    const { onClose } = renderDialog();
    const name = form().getByRole("textbox", { name: "Store or lender" });
    await userEvent.type(name, "H");
    await userEvent.clear(name);
    await choose("Personal loan");
    await userEvent.click(form().getByRole("switch"));
    await choose("Installment loan");

    pressEscape();

    expect(discardQuestion()).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("asks before losing the choice of scheduled payments", async () => {
    renderDialog();
    await choose("Personal loan");
    await userEvent.click(form().getByRole("switch", { name: "Scheduled payments" }));

    await userEvent.click(form().getByRole("button", { name: "Cancel" }));

    expect(discardQuestion()).toBeVisible();
  });
});

describe("LoanFormDialog for a saved loan", () => {
  it.each([HOME_CREDIT, ANA])("closes at once when nothing was changed", (loan) => {
    const { onClose } = renderDialog({ loan });

    pressEscape();

    expect(discardQuestion()).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("asks before losing a change", async () => {
    renderDialog({ loan: ANA });
    await userEvent.type(screen.getByRole("textbox", { name: "Who from" }), "x");

    pressEscape();

    expect(discardQuestion()).toHaveTextContent(
      "The loan will stay as it was before you opened it.",
    );
  });
});
