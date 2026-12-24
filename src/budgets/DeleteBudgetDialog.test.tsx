import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { DECEMBER } from "../test-helpers";
import { DeleteBudgetDialog } from "./DeleteBudgetDialog";

function renderDialog(props: Partial<Parameters<typeof DeleteBudgetDialog>[0]> = {}) {
  const onDelete = vi.fn(async () => null);
  const onClose = vi.fn();
  render(
    <DeleteBudgetDialog
      budget={DECEMBER}
      onDelete={onDelete}
      onClose={onClose}
      fallbackFocus={createRef()}
      {...props}
    />,
  );
  return { onDelete, onClose };
}

const question = () => screen.getByRole("dialog", { name: "Delete this budget?" });

describe("DeleteBudgetDialog", () => {
  it("says which budget it is, and that nothing else changes", () => {
    renderDialog();

    expect(within(question()).getByText("December")).toBeVisible();
    expect(within(question()).getByText("Dec 1 – Dec 31, 2026")).toBeVisible();
    expect(question()).toHaveAccessibleDescription(
      "December Dec 1 – Dec 31, 2026 Your entries and balances will not change. This cannot be undone.",
    );
    expect(question()).not.toHaveTextContent(/days/);
  });

  it("deletes nothing when the budget is kept", async () => {
    const { onDelete, onClose } = renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "Keep budget" }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("stays open and says why when it fails", async () => {
    const message = "This budget no longer exists.";
    renderDialog({ onDelete: async () => ({ kind: "notFound", message }) });

    await userEvent.click(screen.getByRole("button", { name: "Delete budget" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(`Not deleted. ${message}`);
    expect(screen.getByRole("button", { name: "Delete budget" })).toHaveFocus();
  });
});
