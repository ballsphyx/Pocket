import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Account } from "../api/types";
import { GCASH } from "../test-helpers";
import { AccountRow } from "./AccountRow";

function renderRow(account: Account, { onEdit = vi.fn(), onDelete = vi.fn() } = {}) {
  render(
    <ul>
      <AccountRow account={account} onEdit={onEdit} onDelete={onDelete} />
    </ul>,
  );
  return screen.getByRole("listitem");
}

describe("AccountRow", () => {
  it("can have focus only when it is where the page was opened, and only from code", async () => {
    const start = createRef<HTMLLIElement>();
    render(
      <ul>
        <AccountRow account={GCASH} startRow={start} onEdit={vi.fn()} onDelete={vi.fn()} />
      </ul>,
    );
    const row = screen.getByRole("listitem", { name: "GCash, E-wallet, ₱900.00" });
    expect(start.current).toBe(row);

    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Edit GCash, E-wallet" })).toHaveFocus();
    start.current?.focus();

    expect(row).toHaveFocus();
    // Also after a mouse press, when a browser would not show it
    expect(row).toHaveClass("focus:outline-2");
  });

  it("cannot have focus otherwise, and has no name that replaces its text", () => {
    const row = renderRow(GCASH);

    expect(row).not.toHaveAttribute("tabindex");
    expect(row).not.toHaveAttribute("aria-label");
  });

  it("shows the name, type, and balance", () => {
    const row = renderRow(GCASH);

    for (const text of ["GCash", "E-wallet", "₱900.00"]) {
      expect(row).toHaveTextContent(text);
    }
  });

  it.each([
    ["cash", "Cash"],
    ["eWallet", "E-wallet"],
    ["bank", "Bank"],
  ] as const)("shows %s as text, with an icon of its own", (accountType, label) => {
    const row = renderRow({ ...GCASH, name: "Mine", accountType });

    expect(screen.getByText(label)).toBeVisible();
    expect(row.querySelector("svg")?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("shows a negative balance in red, with a minus sign", () => {
    renderRow({ ...GCASH, balanceCentavos: -3_000 });

    expect(screen.getByText("-₱30.00")).toHaveClass("text-danger");
  });

  it("lets long names and balances wrap", () => {
    renderRow({ ...GCASH, name: "A".repeat(50), balanceCentavos: 1_100_000_000_000_000 });

    expect(screen.getByText("A".repeat(50))).toHaveClass("wrap-anywhere");
    expect(screen.getByText("₱11,000,000,000,000.00")).toHaveClass("break-all");
  });

  it("has edit and delete buttons that say which account they are for", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    renderRow(GCASH, { onEdit, onDelete });

    await userEvent.click(screen.getByRole("button", { name: "Edit GCash, E-wallet" }));
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(GCASH);
    expect(onDelete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Delete GCash, E-wallet" }));
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(GCASH);
  });
});
