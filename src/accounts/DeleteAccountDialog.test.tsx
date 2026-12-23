import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CommandError } from "../api/types";
import { GCASH, pressEscape } from "../test-helpers";
import { DeleteAccountDialog } from "./DeleteAccountDialog";

const IN_USE_MESSAGE =
  "GCash is used by 3 entries and 1 transfer. Move them to another account or delete them first.";

function renderDialog(props: Partial<Parameters<typeof DeleteAccountDialog>[0]> = {}) {
  const onClose = vi.fn();
  const onDelete = vi.fn(async (): Promise<CommandError | null> => null);
  render(
    <DeleteAccountDialog
      account={GCASH}
      onDelete={onDelete}
      onClose={onClose}
      fallbackFocus={createRef()}
      {...props}
    />,
  );
  return { onClose, onDelete };
}

describe("DeleteAccountDialog", () => {
  it("shows the name and type, and that deletion is permanent", () => {
    renderDialog();

    const dialog = screen.getByRole("dialog", { name: "Delete this account?" });
    expect(dialog).toHaveAccessibleDescription(/GCash E-wallet This cannot be undone\./);
    expect(screen.getByText("GCash")).toHaveClass("wrap-anywhere");
    expect(screen.getByRole("button", { name: "Keep account" })).toHaveFocus();
  });

  it("deletes only after the user confirms", async () => {
    const { onDelete } = renderDialog();
    expect(onDelete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Delete account" }));

    expect(onDelete).toHaveBeenCalledOnce();
  });

  it.each([
    ["the button", () => userEvent.click(screen.getByRole("button", { name: "Keep account" }))],
    ["Escape", async () => pressEscape()],
  ])("keeps the account with %s", async (_, cancel) => {
    const { onDelete, onClose } = renderDialog();

    await cancel();

    expect(onClose).toHaveBeenCalledOnce();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("only explains why an account in use cannot be deleted", async () => {
    const { onDelete, onClose } = renderDialog({
      account: { ...GCASH, inUseMessage: IN_USE_MESSAGE },
    });

    const dialog = screen.getByRole("dialog", { name: "This account cannot be deleted." });
    expect(dialog).toHaveAccessibleDescription(IN_USE_MESSAGE);
    const [close, ...others] = screen.getAllByRole("button");
    expect(others).toEqual([]);
    expect(close).toHaveAccessibleName("Close");
    expect(close).toHaveFocus();
    await userEvent.click(close as HTMLElement);

    expect(onClose).toHaveBeenCalledOnce();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("closes the explanation with Escape", () => {
    const { onClose } = renderDialog({ account: { ...GCASH, inUseMessage: IN_USE_MESSAGE } });

    pressEscape();

    expect(onClose).toHaveBeenCalledOnce();
  });

  it.each([
    { kind: "inUse", message: IN_USE_MESSAGE },
    { kind: "notFound", message: "This account no longer exists." },
    { kind: "storage", message: "The disk is full." },
  ] as const)("stays open and says why when it is refused after confirming: $kind", async (error) => {
    const { onClose } = renderDialog({ onDelete: async () => error });

    await userEvent.click(screen.getByRole("button", { name: "Delete account" }));

    expect(screen.getByRole("alert")).toHaveTextContent(`Not deleted. ${error.message}`);
    expect(screen.getByRole("button", { name: "Delete account" })).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });
});
