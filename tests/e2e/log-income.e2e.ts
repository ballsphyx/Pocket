import { expect } from "@wdio/globals";
import { startWithoutEntries } from "./support/app";
import {
  button,
  chooseOption,
  chooseType,
  confirmation,
  dialog,
  entryRow,
  entryRows,
  field,
  logEntry,
  openIncomeExpense,
  openNewEntry,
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
