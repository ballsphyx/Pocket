import { $, expect } from "@wdio/globals";
import { restartApp, startWithAccounts, startWithoutEntries } from "./support/app";
import {
  accountRow,
  chooseOption,
  confirmation,
  dialog,
  entryRow,
  entryRows,
  field,
  logEntry,
  openAccounts,
  openHome,
  openIncomeExpense,
  pressEscape,
  totalBalance,
} from "./support/screen";

describe("Correcting an entry", () => {
  before(async () => {
    await startWithoutEntries();
    await openIncomeExpense();
    await logEntry({ type: "Income", amount: "225", category: "Salary" });
    await logEntry({ amount: "125", category: "Food", note: "Lunch" });
  });

  it("opens an entry with its current values, and closes at once when nothing changed", async () => {
    await entryRow(1).$('button[aria-label^="Edit "]').click();

    await expect(dialog("Edit entry")).toBeDisplayed();
    await expect(field("Amount")).toHaveValue("125.00");
    await expect(field("Category")).toHaveValue("food");
    await expect(field("Note")).toHaveValue("Lunch");
    await expect(field("Date")).not.toHaveValue("");

    await pressEscape();

    await expect(dialog("Edit entry")).not.toBeExisting();
    await expect(entryRow(1).$('button[aria-label^="Edit "]')).toBeFocused();
  });

  it("asks before discarding changes, and then leaves the entry unchanged", async () => {
    await entryRow(1).$('button[aria-label^="Edit "]').click();
    await field("Amount").setValue("999");
    await dialog("Edit entry").$("button=Cancel").click();
    await expect(dialog("Discard your changes?")).toBeDisplayed();

    await dialog("Discard your changes?").$("button=Keep editing").click();
    await expect(dialog("Discard your changes?")).not.toBeExisting();
    await expect(field("Amount")).toHaveValue("999");

    await pressEscape();
    await dialog("Discard your changes?").$("button=Discard changes").click();

    await expect(dialog("Edit entry")).not.toBeExisting();
    await expect(entryRow(1).$('button[aria-label^="Edit "]')).toBeFocused();
    await expect(entryRow(1)).toHaveText(/₱125\.00/);
  });

  it("keeps asking however often Escape is pressed", async () => {
    await entryRow(1).$('button[aria-label^="Edit "]').click();
    await field("Amount").setValue("999");

    for (let press = 0; press < 3; press += 1) {
      await pressEscape();
      await expect(dialog("Discard your changes?").$("button=Keep editing")).toBeFocused();
      await pressEscape();
      await expect(dialog("Discard your changes?")).not.toBeExisting();
      await expect(field("Amount")).toBeFocused();
    }

    await pressEscape();
    await dialog("Discard your changes?").$("button=Discard changes").click();
    await expect(dialog("Edit entry")).not.toBeExisting();
  });

  it("rejects invalid values and leaves the entry unchanged", async () => {
    await entryRow(1).$('button[aria-label^="Edit "]').click();
    await field("Amount").setValue("0");
    await dialog("Edit entry").$("button=Save changes").click();

    await expect(dialog("Edit entry").$('[role="alert"]')).toHaveText(/more than zero/);
    await expect(field("Amount")).toBeFocused();
  });

  it("saves a corrected amount", async () => {
    await pressEscape();
    await dialog("Discard your changes?").$("button=Discard changes").click();
    await entryRow(1).$('button[aria-label^="Edit "]').click();
    await field("Amount").setValue("12.50");
    await dialog("Edit entry").$("button=Save changes").click();

    await expect(dialog("Edit entry")).not.toBeExisting();
    await expect(confirmation()).toHaveText(/Successfully updated\s+Expense ₱12\.50/);
    await expect(entryRow(1)).toHaveText(/₱12\.50/);
  });

  it("changes the type together with the category", async () => {
    await entryRow(1).$('button[aria-label^="Edit "]').click();
    await dialog("Edit entry").$("label=Income").click();
    await expect(field("Category")).toHaveValue("");
    await chooseOption("Category", "Gifts");
    await dialog("Edit entry").$("button=Save changes").click();

    await expect(entryRow(1)).toHaveText(/Gifts.*Income.*₱12\.50/s);
  });

  it("still shows the corrections after a restart", async () => {
    await restartApp();
    await openIncomeExpense();

    await expect(entryRow(1)).toHaveText(/Gifts.*Income.*₱12\.50.*Lunch/s);
  });

  it("keeps an entry when deleting it is cancelled", async () => {
    await entryRow(1).$('button[aria-label^="Delete "]').click();
    await expect(dialog("Delete this entry?")).toHaveText(/Income of ₱12\.50.*Gifts/s);

    await dialog("Delete this entry?").$("button=Keep entry").click();

    await expect(dialog("Delete this entry?")).not.toBeExisting();
    await expect(entryRows()).toBeElementsArrayOfSize(2);
    await expect(entryRow(1).$('button[aria-label^="Delete "]')).toBeFocused();
  });

  it("deletes an entry for good after the user confirms", async () => {
    await entryRow(1).$('button[aria-label^="Delete "]').click();
    await dialog("Delete this entry?").$("button=Delete entry").click();

    await expect(confirmation()).toHaveText(/Successfully deleted\s+Income ₱12\.50/);
    await expect($('section[aria-label="Entries"]')).toBeFocused();
    await expect(entryRows()).toBeElementsArrayOfSize(1);

    await restartApp();
    await openIncomeExpense();
    await expect(entryRows()).toBeElementsArrayOfSize(1);
  });
});

describe("Correcting the account of an entry", () => {
  async function expectBalances(wallet: RegExp, gcash: RegExp, total: RegExp) {
    await openAccounts();
    await expect(accountRow(1)).toHaveText(wallet);
    await expect(accountRow(2)).toHaveText(gcash);
    await openHome();
    await expect(totalBalance()).toHaveText(total);
    await openIncomeExpense();
  }

  before(async () => {
    await startWithAccounts([
      { name: "Wallet", type: "cash", startCentavos: 20_000 },
      { name: "GCash", type: "eWallet", startCentavos: 20_000 },
    ]);
    await openIncomeExpense();
    await logEntry({ amount: "120", category: "Food", account: "Wallet" });
    await expectBalances(/Wallet\s*₱80\.00/, /GCash\s*₱200\.00/, /₱280\.00/);
  });

  it("moves the amount to the other account, with the same Total Balance", async () => {
    await entryRow(1).$('button[aria-label^="Edit "]').click();
    await chooseOption("Account", "GCash");
    await dialog("Edit entry").$("button=Save changes").click();
    await dialog("Edit entry").waitForExist({ reverse: true });

    await expect(entryRow(1)).toHaveText(/GCash/);
    await expectBalances(/Wallet\s*₱200\.00/, /GCash\s*₱80\.00/, /₱280\.00/);
  });

  it("no longer counts a deleted entry, after a question that names the account", async () => {
    await entryRow(1).$('button[aria-label^="Delete "]').click();
    await expect(dialog("Delete this entry?")).toHaveText(/Expense of ₱120\.00.*Food.*GCash/s);
    await dialog("Delete this entry?").$("button=Delete entry").click();
    await dialog("Delete this entry?").waitForExist({ reverse: true });

    await expectBalances(/Wallet\s*₱200\.00/, /GCash\s*₱200\.00/, /₱400\.00/);
  });
});
