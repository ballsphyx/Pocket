import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Account, CommandError, Entry } from "../api/types";
import { GCASH, makeEmpty, WALLET } from "../test-helpers";
import { EntryForm } from "./EntryForm";

const saved = async () => null;

function renderForm(onSave: Parameters<typeof EntryForm>[0]["onSave"] = saved) {
  render(<EntryForm categories={categories} accounts={[WALLET]} onSave={onSave} />);
  return {
    amount: screen.getByRole("textbox", { name: "Amount" }),
    category: screen.getByRole("combobox", { name: "Category" }),
    note: screen.getByRole("textbox", { name: "Note" }),
    save: screen.getByRole("button", { name: "Save expense" }),
  };
}

function failWith(error: CommandError) {
  return vi.fn(async () => error);
}

describe("EntryForm", () => {
  it("marks only the amount, category, and account as required", () => {
    const { amount, category, note } = renderForm();

    expect(amount).toBeRequired();
    expect(category).toBeRequired();
    expect(screen.getByRole("combobox", { name: "Account" })).toBeRequired();
    expect(note).not.toBeRequired();
  });

  it("offers the expense categories in order", () => {
    const { category } = renderForm();

    expect(
      within(category)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Choose a category", ...categories.expense.map(({ label }) => label)]);
  });

  it("sends the values as shown", async () => {
    const onSave = vi.fn(saved);
    const { amount, category, note, save } = renderForm(onSave);

    await userEvent.type(amount, "2000.5");
    await userEvent.selectOptions(category, "Food");
    await userEvent.type(note, "Lunch with Sam");
    await userEvent.click(save);

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      entryType: "expense",
      amount: "2,000.5",
      category: "food",
      accountId: 1,
      toAccountId: null,
      note: "Lunch with Sam",
      date: "",
      time: "",
    });
  });

  it("can be saved with Enter", async () => {
    const onSave = vi.fn(saved);
    const { amount } = renderForm(onSave);

    await userEvent.type(amount, "5{Enter}");

    expect(onSave).toHaveBeenCalledOnce();
  });

  it("shows each error beside its field, keeps the values, and moves to the first", async () => {
    const { amount, category, note, save } = renderForm(
      failWith({
        kind: "validation",
        fields: [
          { field: "category", message: "Choose a category." },
          { field: "note", message: "Shorten the note." },
        ],
      }),
    );
    await userEvent.type(amount, "5");
    await userEvent.type(note, "Rice");

    await userEvent.click(save);

    expect(amount).toBeValid();
    expect(category).toHaveAccessibleDescription("Choose a category.");
    expect(note).toHaveAccessibleDescription("Up to 500 characters. Shorten the note.");
    expect(category).toHaveFocus();
    expect(amount).toHaveValue("5");
    expect(note).toHaveValue("Rice");
  });

  it("removes a field's error once the field changes", async () => {
    const { amount, category, save } = renderForm(
      failWith({
        kind: "validation",
        fields: [
          { field: "amount", message: "Enter an amount." },
          { field: "category", message: "Choose a category." },
        ],
      }),
    );
    await userEvent.click(save);

    await userEvent.type(amount, "5");

    expect(amount).toBeValid();
    expect(category).toBeInvalid();
    expect(amount).toHaveFocus();
  });

  it("says that the entry was not saved when storing it fails, and keeps the values", async () => {
    const { amount, note, save } = renderForm(
      failWith({ kind: "storage", message: "The disk is full." }),
    );
    await userEvent.type(amount, "5");
    await userEvent.type(note, "Rice");

    await userEvent.click(save);

    expect(screen.getByRole("alert")).toHaveTextContent("Not saved. The disk is full.");
    expect(amount).toHaveValue("5");
    expect(note).toHaveValue("Rice");
    expect(save).toHaveFocus();
  });

  it("removes the old messages when saving again", async () => {
    const onSave = vi
      .fn<Parameters<typeof EntryForm>[0]["onSave"]>()
      .mockResolvedValueOnce({ kind: "storage", message: "The disk is full." })
      .mockResolvedValueOnce(null);
    const { save } = renderForm(onSave);

    await userEvent.click(save);
    await userEvent.click(save);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains a refused paste beside the amount", async () => {
    const { amount } = renderForm();

    await userEvent.click(amount);
    await userEvent.paste("20,00");

    expect(amount).toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent("could not be pasted");
  });

  it("saves only once while a save is in progress", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const onSave = vi.fn(() => promise);
    const { amount, save } = renderForm(onSave);

    await userEvent.type(amount, "5{Enter}{Enter}");
    await userEvent.click(save);

    expect(onSave).toHaveBeenCalledOnce();
    expect(save).toBeDisabled();
    resolve(null);
    await vi.waitFor(() => expect(save).toBeEnabled());
  });

  describe("switching the entry type", () => {
    it("starts on expense", () => {
      renderForm();

      const types = within(screen.getByRole("radiogroup", { name: "Type" })).getAllByRole("radio");
      expect(types.map((type) => type.getAttribute("value"))).toEqual([
        "expense",
        "income",
        "transfer",
      ]);
      expect(screen.getByRole("radio", { name: "Expense" })).toBeChecked();
    });

    it("offers the matching categories, clears the category, and keeps the other values", async () => {
      const { amount, category, note } = renderForm();
      await userEvent.type(amount, "2000");
      await userEvent.selectOptions(category, "Food");
      await userEvent.type(note, "December pay");

      await userEvent.click(screen.getByRole("radio", { name: "Income" }));

      expect(
        within(category)
          .getAllByRole("option")
          .map((option) => option.textContent),
      ).toEqual(["Choose a category", ...categories.income.map(({ label }) => label)]);
      expect(category).toHaveDisplayValue("Choose a category");
      expect(amount).toHaveValue("2,000");
      expect(note).toHaveValue("December pay");
    });

    it("clears a category that both types have", async () => {
      const { category } = renderForm();
      await userEvent.selectOptions(category, "Other");

      await userEvent.click(screen.getByRole("radio", { name: "Income" }));

      expect(category).toHaveDisplayValue("Choose a category");
    });

    it("works with the keyboard", async () => {
      renderForm();

      await userEvent.tab();
      expect(screen.getByRole("radio", { name: "Expense" })).toHaveFocus();
      await userEvent.keyboard("{ArrowRight}");

      expect(screen.getByRole("radio", { name: "Income" })).toBeChecked();
    });

    it("saves income", async () => {
      const onSave = vi.fn(saved);
      const { amount, category } = renderForm(onSave);
      await userEvent.click(screen.getByRole("radio", { name: "Income" }));
      await userEvent.type(amount, "2000");
      await userEvent.selectOptions(category, "Salary");

      await userEvent.click(screen.getByRole("button", { name: "Save income" }));

      expect(onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ entryType: "income", amount: "2,000", category: "salary" }),
      );
    });
  });

  describe("the account", () => {
    const lunch: Entry = {
      id: 7,
      entryType: "expense",
      amountCentavos: 1_250,
      category: "food",
      accountId: 2,
      toAccountId: null,
      loanId: null,
      note: null,
      occurredAt: "2026-12-22T18:30",
    };

    function renderWith(accounts: Account[], props: Partial<Parameters<typeof EntryForm>[0]> = {}) {
      const form = (givenAccounts: Account[]) => (
        <EntryForm categories={categories} accounts={givenAccounts} onSave={saved} {...props} />
      );
      const { rerender } = render(form(accounts));
      return {
        account: screen.getByRole("combobox", { name: "Account" }),
        showAccounts: (newAccounts: Account[]) => rerender(form(newAccounts)),
      };
    }

    it("offers every account in order with its balance, also a negative one", () => {
      const { account } = renderWith([WALLET, makeEmpty(GCASH, -3_000)]);

      expect(
        within(account)
          .getAllByRole("option")
          .map((option) => option.textContent),
      ).toEqual(["Choose an account", "Wallet (₱200.00)", "GCash (-₱30.00)"]);
    });

    it("starts empty when there is more than one", () => {
      expect(renderWith([WALLET, GCASH]).account).toHaveDisplayValue("Choose an account");
    });

    it("is already chosen when there is only one", () => {
      expect(renderWith([GCASH]).account).toHaveDisplayValue("GCash (₱900.00)");
    });

    it("starts with the account of a saved entry", () => {
      expect(renderWith([WALLET, GCASH], { entry: lunch }).account).toHaveDisplayValue(
        "GCash (₱900.00)",
      );
    });

    it("is sent when it is chosen", async () => {
      const onSave = vi.fn(saved);
      const { account } = renderWith([WALLET, GCASH], { onSave });

      await userEvent.selectOptions(account, "GCash (₱900.00)");
      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));

      expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ accountId: 2 }));
    });

    it("shows its error until it is chosen", async () => {
      const { account } = renderWith([WALLET, GCASH], {
        onSave: failWith({
          kind: "validation",
          fields: [{ field: "account", message: "Choose an account." }],
        }),
      });

      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));
      expect(account).toHaveAccessibleDescription("Choose an account.");
      expect(account).toHaveFocus();

      await userEvent.selectOptions(account, "Wallet (₱200.00)");
      expect(account).toBeValid();
    });

    it("still has to be chosen after switching between income and expense", async () => {
      const { account } = renderWith([WALLET, GCASH], {
        onSave: failWith({
          kind: "validation",
          fields: [
            { field: "category", message: "Choose a category." },
            { field: "account", message: "Choose an account." },
          ],
        }),
      });
      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));

      await userEvent.click(screen.getByRole("radio", { name: "Income" }));

      expect(account).toHaveDisplayValue("Choose an account");
      expect(account).toHaveAccessibleDescription("Choose an account.");
      expect(screen.getByRole("combobox", { name: "Category" })).toHaveAttribute(
        "aria-invalid",
        "false",
      );
    });

    it("is no longer chosen once it is gone, while its error and all other values stay", async () => {
      const onSave = failWith({
        kind: "validation",
        fields: [{ field: "account", message: "Choose an account." }],
      });
      const { account, showAccounts } = renderWith([WALLET, GCASH], { onSave });
      await userEvent.type(screen.getByRole("textbox", { name: "Amount" }), "5");
      await userEvent.selectOptions(account, "GCash (₱900.00)");
      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));

      showAccounts([WALLET]);

      expect(account).toHaveDisplayValue("Choose an account");
      expect(account).toHaveAccessibleDescription("Choose an account.");
      expect(screen.getByRole("textbox", { name: "Amount" })).toHaveValue("5");
      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));
      expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ accountId: null }));
    });
  });

  describe("an account without enough money", () => {
    const EMPTY = "This account is empty. Choose another one, or log income to it first.";
    const TOO_MUCH =
      "This is more than the account has. Enter ₱200.00 or less, or choose another account.";
    const type = (name: string) => screen.getByRole("radio", { name });
    const select = (name: string) => screen.getByRole("combobox", { name });
    const amount = () => screen.getByRole("textbox", { name: "Amount" });
    const spent: Entry = {
      id: 7,
      entryType: "expense",
      amountCentavos: 20_000,
      category: "food",
      accountId: 1,
      toAccountId: null,
      loanId: null,
      note: null,
      occurredAt: "2026-12-22T18:30",
    };

    function renderWith(accounts: Account[], props: Partial<Parameters<typeof EntryForm>[0]> = {}) {
      render(<EntryForm categories={categories} accounts={accounts} onSave={saved} {...props} />);
    }

    it.each(["cash", "eWallet", "bank"] as const)(
      "is refused for an expense as soon as it is chosen, for the type %s",
      async (accountType) => {
        for (const [centavos, label] of [
          [0, "GCash (₱0.00)"],
          [-3_000, "GCash (-₱30.00)"],
        ] as const) {
          renderWith([WALLET, { ...makeEmpty(GCASH, centavos), accountType }]);
          expect(select("Account")).toHaveAttribute("aria-invalid", "false");

          await userEvent.selectOptions(select("Account"), label);

          expect(screen.getByRole("alert")).toHaveTextContent(EMPTY);
          expect(select("Account")).toBeInvalid();
          expect(select("Account")).toHaveAccessibleDescription(EMPTY);

          await userEvent.selectOptions(select("Account"), "Wallet (₱200.00)");
          expect(select("Account")).toBeValid();
          cleanup();
        }
      },
    );

    it("is refused from the start when it is the only one", () => {
      renderWith([makeEmpty(WALLET)]);

      expect(select("Account")).toHaveDisplayValue("Wallet (₱0.00)");
      expect(select("Account")).toHaveAccessibleDescription(EMPTY);
    });

    it("cannot be saved, and keeps the values and the focus on what to fix", async () => {
      const onSave = failWith({
        kind: "validation",
        fields: [{ field: "account", message: EMPTY }],
      });
      renderWith([WALLET, makeEmpty(GCASH)], { onSave });
      await userEvent.type(amount(), "5");
      await userEvent.selectOptions(select("Category"), "Food");
      await userEvent.selectOptions(select("Account"), "GCash (₱0.00)");

      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));

      expect(screen.getAllByRole("alert").map(({ textContent }) => textContent)).toEqual([EMPTY]);
      expect(select("Account")).toHaveFocus();
      expect(amount()).toHaveValue("5");
      expect(select("Category")).toHaveDisplayValue("Food");
    });

    it("can get income, also after an expense was refused", async () => {
      renderWith([makeEmpty(WALLET)], {
        onSave: failWith({ kind: "validation", fields: [{ field: "account", message: EMPTY }] }),
      });
      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));

      await userEvent.click(type("Income"));
      expect(select("Account")).toBeValid();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      await userEvent.click(type("Expense"));
      expect(select("Account")).toHaveAccessibleDescription(EMPTY);
    });

    it("is refused where a transfer comes from, but not where it goes to", async () => {
      renderWith([WALLET, makeEmpty(GCASH)]);
      await userEvent.click(type("Transfer"));

      await userEvent.selectOptions(select("To"), "GCash (₱0.00)");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      await userEvent.selectOptions(select("From"), "GCash (₱0.00)");
      expect(select("From")).toHaveAccessibleDescription(EMPTY);
      expect(select("To")).toBeValid();
    });

    it("is accepted when the saved expense already takes from it", async () => {
      renderWith([makeEmpty(WALLET), makeEmpty(GCASH)], { entry: spent });
      expect(select("Account")).toBeValid();

      await userEvent.selectOptions(select("Account"), "GCash (₱0.00)");
      expect(select("Account")).toHaveAccessibleDescription(EMPTY);

      await userEvent.selectOptions(select("Account"), "Wallet (₱0.00)");
      expect(select("Account")).toBeValid();
    });

    it("is refused when saved income of it becomes an expense", async () => {
      renderWith([makeEmpty(WALLET, -3_000)], {
        entry: { ...spent, entryType: "income", category: "salary" },
      });
      expect(select("Account")).toBeValid();

      await userEvent.click(type("Expense"));

      expect(select("Account")).toHaveAccessibleDescription(EMPTY);
    });

    it.each([
      ["the amount changes", () => userEvent.type(amount(), "{Backspace}")],
      ["another account is chosen", () => userEvent.selectOptions(select("Account"), "GCash (₱900.00)")],
      ["the type becomes income", () => userEvent.click(type("Income"))],
    ])("no longer limits the amount once %s", async (_, change) => {
      renderWith([WALLET, GCASH], {
        onSave: failWith({ kind: "validation", fields: [{ field: "balance", message: TOO_MUCH }] }),
      });
      await userEvent.type(amount(), "500");
      await userEvent.selectOptions(select("Account"), "Wallet (₱200.00)");
      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));
      expect(amount()).toHaveAccessibleDescription(TOO_MUCH);
      expect(amount()).toHaveFocus();

      await change();

      expect(amount()).toBeValid();
    });
  });

  describe("a transfer", () => {
    const TO_TRANSFER_TEXT =
      "Now asks for the accounts the money moves from and to, and no category.";
    const FROM_TRANSFER_TEXT = "Now asks for a category and one account.";
    const topUp: Entry = {
      id: 9,
      entryType: "transfer",
      amountCentavos: 100_000,
      category: null,
      accountId: 2,
      toAccountId: 1,
      loanId: null,
      note: "For the week",
      occurredAt: "2026-12-22T18:30",
    };

    function renderWith(
      props: Partial<Parameters<typeof EntryForm>[0]> = {},
      accounts: Account[] = [WALLET, GCASH],
    ) {
      const form = (givenAccounts: Account[]) => (
        <EntryForm categories={categories} accounts={givenAccounts} onSave={saved} {...props} />
      );
      const { rerender } = render(form(accounts));
      return { showAccounts: (newAccounts: Account[]) => rerender(form(newAccounts)) };
    }

    const type = (name: string) => screen.getByRole("radio", { name });
    const select = (name: string) => screen.getByRole("combobox", { name });

    it("asks for two accounts, both required, and no category", async () => {
      renderWith();

      await userEvent.click(type("Transfer"));

      for (const name of ["From", "To"]) {
        expect(select(name)).toBeRequired();
        expect(select(name)).toHaveDisplayValue("Choose an account");
        expect(
          within(select(name))
            .getAllByRole("option")
            .map((option) => option.textContent),
        ).toEqual(["Choose an account", "Wallet (₱200.00)", "GCash (₱900.00)"]);
      }
      expect(screen.queryByRole("combobox", { name: "Category" })).not.toBeInTheDocument();
      expect(screen.queryByRole("combobox", { name: "Account" })).not.toBeInTheDocument();
      expect(type("Transfer")).toHaveFocus();
    });

    it("is sent with both accounts", async () => {
      const onSave = vi.fn(saved);
      renderWith({ onSave });
      await userEvent.click(type("Transfer"));
      await userEvent.type(screen.getByRole("textbox", { name: "Amount" }), "1000");
      await userEvent.selectOptions(select("From"), "GCash (₱900.00)");
      await userEvent.selectOptions(select("To"), "Wallet (₱200.00)");

      await userEvent.click(screen.getByRole("button", { name: "Save transfer" }));

      expect(onSave).toHaveBeenCalledExactlyOnceWith({
        entryType: "transfer",
        amount: "1,000",
        category: null,
        accountId: 2,
        toAccountId: 1,
        note: "",
        date: "",
        time: "",
      });
    });

    it.each(["Expense", "Income"])(
      "takes the account of %s as From and keeps the rest, and gives it back",
      async (start) => {
        renderWith();
        await userEvent.click(type(start));
        await userEvent.type(screen.getByRole("textbox", { name: "Amount" }), "500");
        await userEvent.selectOptions(select("Category"), "Other");
        await userEvent.selectOptions(select("Account"), "GCash (₱900.00)");
        await userEvent.type(screen.getByRole("textbox", { name: "Note" }), "Cash");
        await userEvent.type(screen.getByLabelText("Date"), "2026-12-22");

        await userEvent.click(type("Transfer"));
        expect(select("From")).toHaveDisplayValue("GCash (₱900.00)");
        expect(select("To")).toHaveDisplayValue("Choose an account");
        await userEvent.selectOptions(select("To"), "Wallet (₱200.00)");

        await userEvent.click(type(start));
        expect(select("Account")).toHaveDisplayValue("GCash (₱900.00)");
        expect(select("Category")).toHaveDisplayValue("Choose a category");
        expect(screen.getByRole("textbox", { name: "Amount" })).toHaveValue("500");
        expect(screen.getByRole("textbox", { name: "Note" })).toHaveValue("Cash");
        expect(screen.getByLabelText("Date")).toHaveValue("2026-12-22");

        await userEvent.click(type("Transfer"));
        expect(select("To")).toHaveDisplayValue("Choose an account");
      },
    );

    it("removes only the errors of the category and accounts when switching either way", async () => {
      const others = [
        { field: "amount", message: "Enter an amount." },
        { field: "note", message: "Shorten the note." },
        { field: "dateTime", message: "Enter both." },
      ] as const;
      const onSave = vi
        .fn<Parameters<typeof EntryForm>[0]["onSave"]>()
        .mockResolvedValueOnce({
          kind: "validation",
          fields: [
            ...others,
            { field: "category", message: "Choose a category." },
            { field: "account", message: "Choose an account." },
          ],
        })
        .mockResolvedValueOnce({
          kind: "validation",
          fields: [
            ...others,
            { field: "account", message: "Choose the account the money comes from." },
            { field: "toAccount", message: "Choose the account the money goes to." },
          ],
        });
      renderWith({ onSave });
      const readErrors = () => screen.queryAllByRole("alert").map(({ textContent }) => textContent);
      await userEvent.click(screen.getByRole("button", { name: "Save expense" }));
      expect(readErrors()).toHaveLength(5);

      await userEvent.click(type("Transfer"));
      expect(readErrors()).toEqual(others.map(({ message }) => message));

      await userEvent.click(screen.getByRole("button", { name: "Save transfer" }));
      expect(select("From")).toHaveAccessibleDescription(
        "Choose the account the money comes from.",
      );
      expect(select("To")).toHaveAccessibleDescription("Choose the account the money goes to.");

      await userEvent.click(type("Income"));
      expect(readErrors()).toEqual(others.map(({ message }) => message));
    });

    it("tells screen readers what it now asks for, without moving focus", async () => {
      renderWith();
      expect(screen.queryByText(/^Now asks/)).not.toBeInTheDocument();
      await userEvent.click(type("Income"));
      expect(screen.queryByText(/^Now asks/)).not.toBeInTheDocument();

      await userEvent.click(type("Transfer"));
      expect(screen.getByText(TO_TRANSFER_TEXT)).toHaveAttribute("aria-live", "polite");
      expect(screen.getByText(TO_TRANSFER_TEXT)).toHaveClass("sr-only");
      expect(type("Transfer")).toHaveFocus();

      await userEvent.click(type("Expense"));
      expect(screen.getByText(FROM_TRANSFER_TEXT)).toHaveAttribute("aria-live", "polite");
      expect(screen.queryByText(TO_TRANSFER_TEXT)).not.toBeInTheDocument();
      expect(type("Expense")).toHaveFocus();
    });

    it("cannot be chosen with only one account, and says why", async () => {
      renderWith({}, [WALLET]);

      expect(type("Transfer")).toBeDisabled();
      expect(screen.getByRole("radiogroup", { name: "Type" })).toHaveAccessibleDescription(
        "To log a transfer, you need at least two accounts.",
      );
      await userEvent.click(type("Transfer"));
      expect(type("Expense")).toBeChecked();
    });

    it("does not explain that when there are two accounts", () => {
      renderWith();

      expect(type("Transfer")).toBeEnabled();
      expect(screen.queryByText(/at least two accounts/)).not.toBeInTheDocument();
    });

    it("cannot be made of a saved entry", () => {
      renderWith({
        entry: { ...topUp, entryType: "expense", category: "food", toAccountId: null },
      });

      expect(screen.getAllByRole("radio")).toHaveLength(2);
      expect(screen.queryByRole("radio", { name: "Transfer" })).not.toBeInTheDocument();
    });

    it("stays one when it is edited, starting with its saved values", async () => {
      const onSave = vi.fn(saved);
      renderWith({ entry: topUp, onSave });

      expect(screen.queryByRole("radio")).not.toBeInTheDocument();
      expect(select("From")).toHaveDisplayValue("GCash (₱900.00)");
      expect(select("To")).toHaveDisplayValue("Wallet (₱200.00)");
      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(onSave).toHaveBeenCalledExactlyOnceWith({
        entryType: "transfer",
        amount: "1,000.00",
        category: null,
        accountId: 2,
        toAccountId: 1,
        note: "For the week",
        date: "2026-12-22",
        time: "18:30",
      });
    });

    it("still says why it was not saved when its type is refused", async () => {
      renderWith({
        entry: topUp,
        onSave: failWith({
          kind: "validation",
          fields: [{ field: "entryType", message: "A transfer cannot be changed." }],
        }),
      });

      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(screen.getByRole("alert")).toHaveTextContent("A transfer cannot be changed.");
    });

    it.each([
      ["From", GCASH, WALLET],
      ["To", WALLET, GCASH],
    ])("clears only %s when its account is gone", (cleared, goneAccount, keptAccount) => {
      const { showAccounts } = renderWith({ entry: topUp });

      showAccounts([keptAccount]);

      expect(select(cleared)).toHaveDisplayValue("Choose an account");
      expect(within(select(cleared)).queryByText(new RegExp(goneAccount.name))).toBeNull();
      expect(select(cleared === "From" ? "To" : "From")).toHaveDisplayValue(
        new RegExp(keptAccount.name),
      );
    });
  });

  describe("the date and time", () => {
    it("is optional and says what happens without it", () => {
      renderForm();

      for (const name of ["Date", "Time"]) {
        const field = screen.getByLabelText(name);
        expect(field).not.toBeRequired();
        expect(field).toHaveAccessibleDescription("Leave both empty to use the time of saving.");
      }
    });

    it("is sent with the other values", async () => {
      const onSave = vi.fn(saved);
      const { save } = renderForm(onSave);
      await userEvent.type(screen.getByLabelText("Date"), "2026-12-22");
      await userEvent.type(screen.getByLabelText("Time"), "18:30");

      await userEvent.click(save);

      expect(onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ date: "2026-12-22", time: "18:30" }),
      );
    });

    it("is kept when the entry type changes or saving fails", async () => {
      const { save } = renderForm(failWith({ kind: "storage", message: "The disk is full." }));
      await userEvent.type(screen.getByLabelText("Date"), "2026-12-22");
      await userEvent.type(screen.getByLabelText("Time"), "18:30");

      await userEvent.click(screen.getByRole("radio", { name: "Income" }));
      await userEvent.click(save);

      expect(screen.getByLabelText("Date")).toHaveValue("2026-12-22");
      expect(screen.getByLabelText("Time")).toHaveValue("18:30");
    });

    it("moves to the date when it is invalid, until it changes", async () => {
      const message = "The date and time cannot be in the future.";
      const { save } = renderForm(
        failWith({ kind: "validation", fields: [{ field: "dateTime", message }] }),
      );

      await userEvent.click(save);
      expect(screen.getByRole("alert")).toHaveTextContent(message);
      expect(screen.getByLabelText("Date")).toHaveFocus();

      await userEvent.type(screen.getByLabelText("Date"), "2026-12-22");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });
});
