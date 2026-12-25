import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { CommandError, DeletableEntry } from "../api/types";
import { ADJUSTMENT, GCASH, pressEscape, WALLET } from "../test-helpers";
import { DeleteEntryDialog } from "./DeleteEntryDialog";

const lunch: DeletableEntry = {
  id: 7,
  entryType: "expense",
  amountCentavos: 125_050,
  category: "food",
  accountId: 1,
  toAccountId: null,
  loanId: null,
  note: "Lunch with Sam",
  occurredAt: "2026-12-22T18:30",
};

function renderDialog(props: Partial<Parameters<typeof DeleteEntryDialog>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <DeleteEntryDialog
      entry={lunch}
      categories={categories}
      accounts={[WALLET, GCASH]}
      onDelete={async () => null}
      onClose={onClose}
      fallbackFocus={createRef()}
      {...props}
    />,
  );
  return {
    onClose,
    dialog: screen.getByRole("dialog", { name: "Delete this entry?" }),
    confirm: screen.getByRole("button", { name: "Delete entry" }),
    keep: screen.getByRole("button", { name: "Keep entry" }),
  };
}

describe("DeleteEntryDialog", () => {
  it("shows which entry it is about and that deletion is permanent", () => {
    const { dialog } = renderDialog();

    for (const text of ["Expense of ₱1,250.50", "Food", "Wallet", "Dec 22, 2026, 6:30 PM"]) {
      expect(dialog).toHaveTextContent(text);
    }
    expect(dialog).toHaveTextContent(/cannot be undone/i);
    expect(dialog).toHaveAccessibleDescription(/Expense of ₱1,250\.50/);
  });

  it("calls a transfer a transfer, and shows both accounts", () => {
    render(
      <DeleteEntryDialog
        entry={{
          id: 9,
          entryType: "transfer",
          amountCentavos: 100_000,
          category: null,
          accountId: 2,
          toAccountId: 1,
          loanId: null,
          note: null,
          occurredAt: "2026-12-22T18:30",
        }}
        categories={categories}
        accounts={[WALLET, GCASH]}
        onDelete={async () => null}
        onClose={() => {}}
        fallbackFocus={createRef()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "Delete this transfer?" });
    for (const text of ["Transfer of ₱1,000.00", "GCash → Wallet", "Dec 22, 2026, 6:30 PM"]) {
      expect(dialog).toHaveTextContent(text);
    }
    expect(dialog).toHaveAccessibleDescription(/Transfer of ₱1,000\.00 From GCash to Wallet/);
    expect(screen.getByRole("button", { name: "Keep transfer" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Delete transfer" })).toBeVisible();
  });

  it.each([
    [-15_000, "-₱150.00"],
    [15_000, "+₱150.00"],
  ])("calls a balance adjustment that, and shows its difference of %i", (amountCentavos, difference) => {
    render(
      <DeleteEntryDialog
        entry={{ ...ADJUSTMENT, amountCentavos }}
        categories={categories}
        accounts={[WALLET, GCASH]}
        onDelete={async () => null}
        onClose={() => {}}
        fallbackFocus={createRef()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "Delete this balance adjustment?" });
    for (const text of [
      `Balance adjustment of ${difference}`,
      "Wallet",
      "Dec 23, 2026, 6:30 PM",
      "This cannot be undone.",
    ]) {
      expect(dialog).toHaveTextContent(text);
    }
    expect(screen.getByRole("button", { name: "Keep balance adjustment" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Delete balance adjustment" })).toBeVisible();
  });

  it("starts on the button that keeps the entry", () => {
    const { keep } = renderDialog();

    expect(keep).toHaveFocus();
  });

  it("deletes only after the user confirms", async () => {
    const onDelete = vi.fn(async () => null);
    const { confirm } = renderDialog({ onDelete });
    expect(onDelete).not.toHaveBeenCalled();

    await userEvent.click(confirm);

    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("deletes only once, and cannot be cancelled meanwhile", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const onDelete = vi.fn(() => promise);
    const { confirm, keep, onClose } = renderDialog({ onDelete });

    await userEvent.click(confirm);
    await userEvent.click(confirm);
    pressEscape();

    expect(onDelete).toHaveBeenCalledOnce();
    expect(confirm).toBeDisabled();
    expect(keep).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
    resolve(null);
    await vi.waitFor(() => expect(confirm).toBeEnabled());
  });

  it.each([
    ["the button", (keep: HTMLElement) => userEvent.click(keep)],
    ["Escape", async () => pressEscape()],
  ])("keeps the entry with %s", async (_, cancel) => {
    const onDelete = vi.fn(async () => null);
    const { keep, onClose } = renderDialog({ onDelete });

    await cancel(keep);

    expect(onClose).toHaveBeenCalledOnce();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("stays open and says what went wrong when deleting fails", async () => {
    const error: CommandError = { kind: "storage", message: "The disk is full." };
    const { confirm, onClose } = renderDialog({ onDelete: async () => error });

    await userEvent.click(confirm);

    expect(screen.getByRole("alert")).toHaveTextContent("Not deleted. The disk is full.");
    expect(confirm).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });
});
