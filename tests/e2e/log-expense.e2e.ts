import { $, expect } from "@wdio/globals";
import { restartApp, startWithoutEntries } from "./support/app";
import {
  button,
  confirmation,
  entryRow,
  entryRows,
  field,
  logEntry,
} from "./support/screen";

describe("Logging an expense", () => {
  before(startWithoutEntries);

  it("invites the user to log a first entry", async () => {
    await expect($("p*=Log your first entry")).toBeDisplayed();
  });

  it("points out each missing field and saves nothing", async () => {
    await button("Save expense").click();

    await expect($("p=Enter an amount.")).toBeDisplayed();
    await expect($("p=Choose a category.")).toBeDisplayed();
    await expect(field("Amount")).toBeFocused();
    await expect(entryRows()).toBeElementsArrayOfSize(0);
  });

  it("adds commas while typing and lists the saved expense", async () => {
    await field("Amount").setValue("2000.5");
    await expect(field("Amount")).toHaveValue("2,000.5");

    await logEntry({ amount: "2000.5", category: "Food", note: "Lunch with Sam" });

    await expect(confirmation()).toHaveText("Expense of ₱2,000.50 saved.");
    await expect(entryRow(1)).toHaveText(/Food.*Expense.*₱2,000\.50.*Lunch with Sam/s);
    await expect(field("Amount")).toHaveValue("");
  });

  it("still lists the expense, unchanged, after a restart", async () => {
    const textBefore = await entryRow(1).getText();

    await restartApp();

    await expect(entryRows()).toBeElementsArrayOfSize(1);
    await expect(entryRow(1)).toHaveText(textBefore);
  });
});
