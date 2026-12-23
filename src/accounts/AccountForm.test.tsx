import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CommandError } from "../api/types";
import { GCASH } from "../test-helpers";
import { AccountForm } from "./AccountForm";

const saved = async () => null;
const START_BALANCE_TEXT =
  "A new account starts at ₱0.00. To add money you already have, log it as income.";

function renderForm(onSave: Parameters<typeof AccountForm>[0]["onSave"] = saved) {
  render(<AccountForm onSave={onSave} />);
  return {
    name: screen.getByRole("textbox", { name: "Name" }),
    type: screen.getByRole("radiogroup", { name: "Type" }),
    save: screen.getByRole("button", { name: "Save account" }),
  };
}

function failWith(error: CommandError) {
  return vi.fn(async () => error);
}

describe("AccountForm", () => {
  it("starts with an empty name and no type, both required", () => {
    const { name, type } = renderForm();

    expect(name).toHaveValue("");
    expect(name).toBeRequired();
    expect(type).toBeRequired();
    expect(screen.getAllByRole("radio").map((radio) => radio.getAttribute("value"))).toEqual([
      "cash",
      "eWallet",
      "bank",
    ]);
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio).not.toBeChecked();
    }
  });

  it("says how a new account starts, without a field for its balance", () => {
    const { name } = renderForm();

    expect(name).toHaveAccessibleDescription(START_BALANCE_TEXT);
    expect(screen.getAllByRole("textbox")).toEqual([name]);
  });

  it("sends the values as shown", async () => {
    const onSave = vi.fn(saved);
    const { name, save } = renderForm(onSave);

    await userEvent.type(name, "GCash");
    await userEvent.click(screen.getByRole("radio", { name: "E-wallet" }));
    await userEvent.click(save);

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ name: "GCash", accountType: "eWallet" });
  });

  it("shows each error beside its field, keeps the values, and moves to the first", async () => {
    const { name, type, save } = renderForm(
      failWith({
        kind: "validation",
        fields: [
          { field: "name", message: "This name is used." },
          { field: "accountType", message: "Choose a type." },
        ],
      }),
    );
    await userEvent.type(name, "GCash");

    await userEvent.click(save);

    expect(name).toHaveAccessibleDescription(`${START_BALANCE_TEXT} This name is used.`);
    expect(name).toHaveValue("GCash");
    expect(name).toHaveFocus();
    expect(type).toHaveAccessibleDescription("Choose a type.");
  });

  it("moves to the type when only that is missing, and removes its error once it is chosen", async () => {
    const { type, save } = renderForm(
      failWith({
        kind: "validation",
        fields: [{ field: "accountType", message: "Choose a type." }],
      }),
    );

    await userEvent.click(save);
    expect(screen.getByRole("radio", { name: "Cash" })).toHaveFocus();

    await userEvent.click(screen.getByRole("radio", { name: "Bank" }));
    expect(type).toBeValid();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says that the account was not saved when storing it fails, and keeps the values", async () => {
    const { name, save } = renderForm(
      failWith({ kind: "storage", message: "The disk is full." }),
    );
    await userEvent.type(name, "GCash");

    await userEvent.click(save);

    expect(screen.getByRole("alert")).toHaveTextContent("Not saved. The disk is full.");
    expect(name).toHaveValue("GCash");
    expect(save).toHaveFocus();
  });

  it("saves only once while a save is in progress", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const onSave = vi.fn(() => promise);
    const { name, save } = renderForm(onSave);

    await userEvent.type(name, "GCash{Enter}{Enter}");
    await userEvent.click(save);

    expect(onSave).toHaveBeenCalledOnce();
    expect(save).toBeDisabled();
    resolve(null);
    await vi.waitFor(() => expect(save).toBeEnabled());
  });

  it("starts with the saved values when editing, without saying how a new one starts", async () => {
    const onSave = vi.fn(saved);
    render(<AccountForm account={GCASH} onSave={onSave} />);
    const name = screen.getByRole("textbox", { name: "Name" });

    expect(name).toHaveValue("GCash");
    expect(name).not.toHaveAccessibleDescription();
    expect(screen.queryByText(START_BALANCE_TEXT)).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "E-wallet" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Bank" }));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ name: "GCash", accountType: "bank" });
  });
});
