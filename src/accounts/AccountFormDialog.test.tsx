import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Account, CommandError } from "../api/types";
import { GCASH, pressEscape } from "../test-helpers";
import { AccountFormDialog } from "./AccountFormDialog";

interface DialogOptions {
  account?: Account;
  onSave?: () => Promise<CommandError | null>;
}

function renderDialog({ account, onSave = async () => null }: DialogOptions = {}) {
  const onClose = vi.fn();
  render(
    <AccountFormDialog
      account={account}
      onSave={onSave}
      onClose={onClose}
      fallbackFocus={createRef()}
    />,
  );
  return { onClose };
}

function discardQuestion() {
  return screen.queryByRole("dialog", { name: "Discard your changes?" });
}

describe("AccountFormDialog for a new account", () => {
  function newForm() {
    return within(screen.getByRole("dialog", { name: "New account" }));
  }

  it("starts on the name", () => {
    renderDialog();

    expect(newForm().getByRole("textbox", { name: "Name" })).toHaveFocus();
  });

  it.each([
    ["the button", () => userEvent.click(newForm().getByRole("button", { name: "Cancel" }))],
    ["Escape", async () => pressEscape()],
  ])("closes at once with %s when nothing was entered", async (_, cancel) => {
    const { onClose } = renderDialog();

    await cancel();

    expect(onClose).toHaveBeenCalledOnce();
    expect(discardQuestion()).not.toBeInTheDocument();
  });

  it.each([
    ["the name", () => userEvent.type(newForm().getByRole("textbox", { name: "Name" }), "G")],
    ["the type", () => userEvent.click(newForm().getByRole("radio", { name: "Bank" }))],
  ])("asks before losing %s", async (_, change) => {
    const { onClose } = renderDialog();
    await change();

    pressEscape();

    expect(discardQuestion()).toHaveTextContent("The new account will not be saved.");
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("does not close while saving", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const { onClose } = renderDialog({ onSave: () => promise });
    await userEvent.type(newForm().getByRole("textbox", { name: "Name" }), "GCash{Enter}");

    pressEscape();

    expect(onClose).not.toHaveBeenCalled();
    resolve(null);
    await vi.waitFor(() =>
      expect(newForm().getByRole("button", { name: "Save account" })).toBeEnabled(),
    );
  });
});

describe("AccountFormDialog for a saved account", () => {
  function editForm() {
    return within(screen.getByRole("dialog", { name: "Edit account" }));
  }

  it("closes at once when nothing changed", () => {
    const { onClose } = renderDialog({ account: GCASH });
    expect(editForm().getByRole("textbox", { name: "Name" })).toHaveFocus();

    pressEscape();

    expect(onClose).toHaveBeenCalledOnce();
    expect(discardQuestion()).not.toBeInTheDocument();
  });

  it.each([
    ["the name", () => userEvent.type(editForm().getByRole("textbox", { name: "Name" }), "!")],
    ["the type", () => userEvent.click(editForm().getByRole("radio", { name: "Bank" }))],
    ["the balance", () => userEvent.type(editForm().getByRole("textbox", { name: "Balance" }), "1")],
  ])("asks before losing a change of %s", async (_, change) => {
    const { onClose } = renderDialog({ account: GCASH });
    await change();

    await userEvent.click(editForm().getByRole("button", { name: "Cancel" }));

    expect(discardQuestion()).toHaveTextContent(
      "The account will stay as it was before you opened it.",
    );
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
