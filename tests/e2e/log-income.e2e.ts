import { expect } from "@wdio/globals";
import { startWithoutAccounts, startWithoutEntries } from "./support/app";
import {
  accountRow,
  addAccount,
  button,
  chooseOption,
  chooseType,
  confirmation,
  dialog,
  entryRow,
  entryRows,
  field,
  logEntry,
  openAccounts,
  openHome,
  openIncomeExpense,
  openNewEntry,
  totalBalance,
} from "./support/screen";

describe("Logging income", () => {
  before(async () => {
    await startWithoutEntries();
    await openIncomeExpense();
  });

  it("clears only the category when the type changes", async () => {
    await openNewEntry();
    await field("Amount").setValue("2000");
    await chooseOption("Category", "Food");
    await field("Note").setValue("December pay");

    await chooseType("Income");

    await expect(field("Category")).toHaveValue("");
    await expect(field("Amount")).toHaveValue("2,000");
    await expect(field("Note")).toHaveValue("December pay");
  });

  it("lists the entry as income", async () => {
    await chooseOption("Category", "Salary");
    await button("Save income").click();

    await expect(confirmation()).toHaveText(/Successfully logged\s+Income ₱2,000\.00/);
    await expect(entryRow(1)).toHaveText(/Salary.*Income.*₱2,000\.00/s);
  });

  it("can be told apart from an expense by its words", async () => {
    await expect(dialog("New entry")).not.toBeExisting();
    await logEntry({ type: "Expense", amount: "2000", category: "Food" });

    await expect(entryRows()).toBeElementsArrayOfSize(2);
    await expect(entryRow(1)).toHaveText(/Expense/);
  });
});

describe("Logging the money that a new account already holds", () => {
  before(async () => {
    await startWithoutAccounts();
    await openAccounts();
    await addAccount({ name: "BPI", type: "Bank" });
    await openIncomeExpense();
  });

  it("starts with the only account chosen, which is not a change", async () => {
    await openNewEntry();
    await expect(field("Account")).toHaveText(expect.stringContaining("BPI (₱0.00)"));

    await dialog("New entry").$("button=Cancel").click();

    await expect(dialog("New entry")).not.toBeExisting();
    await expect(dialog("Discard your changes?")).not.toBeExisting();
  });

  it("gives the account and the Total Balance that money", async () => {
    await logEntry({ type: "Income", amount: "5000", category: "Other" });

    await openAccounts();
    await expect(accountRow(1)).toHaveText(/BPI.*₱5,000\.00/s);
    await openHome();
    await expect(totalBalance()).toHaveText(/₱5,000\.00/);
  });
});
