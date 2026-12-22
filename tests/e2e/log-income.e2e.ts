import { expect } from "@wdio/globals";
import { startWithoutEntries } from "./support/app";
import {
  chooseOption,
  chooseType,
  confirmation,
  entryRow,
  entryRows,
  field,
  logEntry,
} from "./support/screen";

describe("Logging income", () => {
  before(startWithoutEntries);

  it("clears only the category when the type changes", async () => {
    await field("Amount").setValue("2000");
    await chooseOption("Category", "Food");
    await field("Note").setValue("December pay");

    await chooseType("Income");

    await expect(field("Category")).toHaveValue("");
    await expect(field("Amount")).toHaveValue("2,000");
    await expect(field("Note")).toHaveValue("December pay");
  });

  it("lists the entry as income", async () => {
    await logEntry({ type: "Income", amount: "2000", category: "Salary" });

    await expect(confirmation()).toHaveText("Income of ₱2,000.00 saved.");
    await expect(entryRow(1)).toHaveText(/Salary.*Income.*₱2,000\.00/s);
  });

  it("can be told apart from an expense by its words", async () => {
    await logEntry({ type: "Expense", amount: "2000", category: "Food" });

    await expect(entryRows()).toBeElementsArrayOfSize(2);
    await expect(entryRow(1)).toHaveText(/Expense/);
  });
});
