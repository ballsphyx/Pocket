import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Account, AccountEdit, CommandError } from "../api/types";
import { GCASH } from "../test-helpers";
import { AccountForm } from "./AccountForm";

const saved = async () => null;
const START_BALANCE_TEXT =
  "A new account starts at ₱0.00. To add money you already have, log it as income.";

const ADJUSTMENT_TEXT =
  "If you change this, the difference is recorded as a balance adjustment, not as income or an expense.";

function renderForm(onSave: () => Promise<CommandError | null> = saved) {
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

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      name: "GCash",
      accountType: "bank",
      balance: "900.00",
      shownBalanceCentavos: 90_000,
    });
  });

  describe("the balance of a saved account", () => {
    function renderEditForm(
      account: Account = GCASH,
      onSave: (input: AccountEdit) => Promise<CommandError | null> = saved,
    ) {
      render(<AccountForm account={account} onSave={onSave} />);
      return {
        balance: screen.getByRole("textbox", { name: "Balance" }),
        save: screen.getByRole("button", { name: "Save changes" }),
      };
    }

    const refuseBalance = () =>
      failWith({
        kind: "validation",
        fields: [{ field: "accountBalance", message: "Enter a balance." }],
      });

    it.each([
      [125_050, "1,250.50"],
      [0, "0.00"],
      [-3000, "-30.00"],
      [-1, "-0.01"],
    ])("starts as it is saved: %i centavos", (balanceCentavos, shown) => {
      const { balance } = renderEditForm({ ...GCASH, balanceCentavos });

      expect(balance).toHaveValue(shown);
      expect(balance).toBeRequired();
      expect(balance).toHaveAccessibleDescription(ADJUSTMENT_TEXT);
    });

    it("gets commas while typing, and is sent with the one that was shown first", async () => {
      const onSave = vi.fn(saved);
      const { balance, save } = renderEditForm(GCASH, onSave);

      await userEvent.clear(balance);
      await userEvent.type(balance, "1234567.8");
      expect(balance).toHaveValue("1,234,567.8");
      await userEvent.click(save);

      expect(onSave).toHaveBeenCalledExactlyOnceWith({
        name: "GCash",
        accountType: "eWallet",
        balance: "1,234,567.8",
        shownBalanceCentavos: 90_000,
      });
    });

    it("keeps a minus sign, so that saving can explain it", async () => {
      const onSave = vi.fn(saved);
      const { balance, save } = renderEditForm(GCASH, onSave);

      await userEvent.clear(balance);
      await userEvent.type(balance, "-50");
      await userEvent.click(save);

      expect(balance).toHaveValue("-50");
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ balance: "-50" }));
    });

    it("shows why it was refused, keeps it, and removes the message once it changes", async () => {
      const { balance, save } = renderEditForm(GCASH, refuseBalance());
      await userEvent.clear(balance);

      await userEvent.click(save);

      expect(balance).toHaveAccessibleDescription(`${ADJUSTMENT_TEXT} Enter a balance.`);
      expect(balance).toBeInvalid();
      expect(balance).toHaveFocus();
      expect(balance).toHaveValue("");

      await userEvent.type(balance, "5");
      expect(balance).toBeValid();
      expect(balance).toHaveAccessibleDescription(ADJUSTMENT_TEXT);
    });

    it("says that text that is no amount could not be pasted", async () => {
      const { balance } = renderEditForm();
      await userEvent.click(balance);

      await userEvent.paste("about 500");

      expect(balance).toHaveValue("900.00");
      expect(balance).toHaveAccessibleDescription(/That could not be pasted\./);
    });
  });
});
