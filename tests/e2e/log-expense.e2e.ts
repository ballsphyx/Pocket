import { $, expect } from "@wdio/globals";
import { restartApp, startWithoutEntries } from "./support/app";
import {
  button,
  confirmation,
  dialog,
  entryRow,
  entryRows,
  field,
  fillInEntry,
  openIncomeExpense,
  openNewEntry,
  pressEscape,
} from "./support/screen";

describe("Logging an expense", () => {
  before(async () => {
    await startWithoutEntries();
    await openIncomeExpense();
  });

  it("invites the user to log a first entry", async () => {
    await expect($("p*=log your first entry")).toBeDisplayed();
  });

  it("points out each missing field and saves nothing", async () => {
    await openNewEntry();
    await button("Save expense").click();

    await expect($("p=Enter an amount.")).toBeDisplayed();
    await expect($("p=Choose a category.")).toBeDisplayed();
    await expect(field("Amount")).toBeFocused();
    await expect(entryRows()).toBeElementsArrayOfSize(0);
  });

  it("adds commas while typing, closes the form, and lists the saved expense", async () => {
    await fillInEntry({ amount: "2000.5", category: "Food", note: "Lunch with Sam" });
    await expect(field("Amount")).toHaveValue("2,000.5");

    await button("Save expense").click();

    await expect(confirmation()).toHaveText(/Successfully logged\s+Expense ₱2,000\.50/);
    await expect(entryRow(1)).toHaveText(/Food.*Expense.*₱2,000\.50.*Lunch with Sam/s);
    await expect(dialog("New entry")).not.toBeExisting();
    await expect(button("Log")).toBeFocused();
  });

  it("asks before losing a half-filled entry", async () => {
    await openNewEntry();
    await field("Amount").setValue("5");
    await pressEscape();
    await expect(dialog("Discard your changes?")).toBeDisplayed();

    await dialog("Discard your changes?").$("button=Discard changes").click();

    await expect(dialog("New entry")).not.toBeExisting();
    await expect(button("Log")).toBeFocused();
    await expect(entryRows()).toBeElementsArrayOfSize(1);
  });

  it("still lists the expense, unchanged, after a restart", async () => {
    const textBefore = await entryRow(1).getText();

    await restartApp();
    await openIncomeExpense();

    await expect(entryRows()).toBeElementsArrayOfSize(1);
    await expect(entryRow(1)).toHaveText(textBefore);
  });
});
