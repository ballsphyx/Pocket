import { $, browser, expect } from "@wdio/globals";
import { Key } from "webdriverio";
import { changeDatabase, restartApp, startWithAccounts } from "./support/app";
import {
  accountCard,
  accountRow,
  button,
  confirmation,
  dialog,
  editAccount,
  entryRow,
  entryRows,
  field,
  isFocusFullyVisible,
  logEntry,
  openAccounts,
  openEditAccount,
  openHome,
  openIncomeExpense,
  openNewAccount,
  pageButton,
  pressEscape,
  readFocus,
  recentRow,
  recentRows,
  setWindowSize,
  totalBalance,
} from "./support/screen";

describe("Changing the balance of an account", () => {
  before(async () => {
    await startWithAccounts([
      { name: "Wallet", type: "cash", startCentavos: 50_000 },
      { name: "GCash", type: "eWallet", startCentavos: 100_000 },
    ]);
    await openAccounts();
  });

  it("gives the account exactly that balance, also after a restart", async () => {
    await openEditAccount(1);
    await expect(field("Balance")).toHaveValue("500.00");
    await field("Balance").setValue("350");
    await button("Save changes").click();
    await dialog("Edit account").waitForExist({ reverse: true });
    await expect(confirmation()).toHaveText(/Successfully updated\s*Wallet\s*₱350\.00/);

    for (const isRestarted of [false, true]) {
      if (isRestarted) {
        await restartApp();
      } else {
        await openHome();
      }
      await expect(totalBalance()).toHaveText(/₱1,350\.00/);
      await expect(accountCard(1)).toHaveText(/Wallet.*₱350\.00/s);
      await openAccounts();
      await expect(accountRow(1)).toHaveText(/Wallet.*₱350\.00/s);
      await expect(accountRow(2)).toHaveText(/GCash.*₱1,000\.00/s);
    }
  });

  it("refuses a balance that is negative, missing, or too large, and changes nothing", async () => {
    await openEditAccount(1);
    for (const [balance, message] of [
      ["-50", "The balance cannot be negative. Enter ₱0.00 or more."],
      ["1000000000", "Enter a balance of ₱999,999,999.99 or less."],
    ] as const) {
      await field("Balance").setValue(balance);
      await button("Save changes").click();
      await expect($(`p=${message}`)).toBeDisplayed();
      await expect(field("Balance")).toBeFocused();
    }
    await field("Balance").clearValue();
    await button("Save changes").click();
    await expect($("p=Enter a balance.")).toBeDisplayed();

    await pressEscape();
    await button("Discard changes").click();
    await dialog("Edit account").waitForExist({ reverse: true });
    await expect(accountRow(1)).toHaveText(/Wallet.*₱350\.00/s);
  });

  it("accepts ₱0.00", async () => {
    await editAccount(1, { balance: "0" });

    await expect(accountRow(1)).toHaveText(/Wallet.*₱0\.00/s);
    await openHome();
    await expect(totalBalance()).toHaveText(/₱1,000\.00/);
    await openAccounts();
  });

  it("keeps a negative balance when only the name changes", async () => {
    changeDatabase(
      `INSERT INTO entries (entry_type, amount_centavos, account_id, category, occurred_at)
       VALUES ('expense', 3000, 1, 'food', '2026-01-01T12:00')`,
    );
    await restartApp();
    await openAccounts();

    await editAccount(1, { name: "Purse" });

    await expect(accountRow(1)).toHaveText(/Purse.*-₱30\.00/s);
  });

  it("does not ask for a balance for a new account", async () => {
    await openNewAccount();

    await expect(field("Name")).toBeDisplayed();
    await expect(field("Balance")).not.toExist();
    await pressEscape();
    await dialog("New account").waitForExist({ reverse: true });
  });
});

describe("Going to an account from the home page", () => {
  const accountsUpTo = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      name: `Account ${index + 1}`,
      type: "bank" as const,
    }));

  it("opens the Accounts page with visible focus on the pressed account, and no form", async () => {
    await startWithAccounts([
      { name: "Wallet", type: "cash", startCentavos: 50_000 },
      { name: "GCash", type: "eWallet", startCentavos: 100_000 },
    ]);

    await accountCard(2).$("button").click();

    await expect($("h1")).toHaveText("Accounts");
    await expect(pageButton("Accounts")).toHaveAttribute("aria-current", "page");
    await expect($("dialog[open]")).not.toExist();
    await expect(accountRow(2)).toBeFocused();
    expect(await readFocus()).toEqual({ name: "GCash, E-wallet, ₱1,000.00", isVisible: true });
    expect(await isFocusFullyVisible()).toBe(true);
  });

  it("then reaches the form of that account with Tab and Enter", async () => {
    await browser.keys(Key.Tab);
    expect((await readFocus()).name).toBe("Edit GCash, E-wallet");
    await browser.keys(Key.Enter);

    await dialog("Edit account").waitForDisplayed();
    await expect(field("Name")).toHaveValue("GCash");
    await expect(field("Balance")).toHaveValue("1,000.00");
    await pressEscape();
    await dialog("Edit account").waitForExist({ reverse: true });
  });

  it("does nothing when the Total Balance is pressed", async () => {
    await openHome();

    await totalBalance().click();

    await expect($("h1")).toHaveText("Home");
    await expect($("dialog[open]")).not.toExist();
    await expect(totalBalance().$("button, input, [tabindex]")).not.toExist();
  });

  it("scrolls to an account that would be out of view", async () => {
    await startWithAccounts(accountsUpTo(7));
    await setWindowSize(360, 480);

    await accountCard(4).$("button").click();

    await expect(accountRow(4)).toBeFocused();
    expect(await isFocusFullyVisible()).toBe(true);
    await setWindowSize(1000, 760);
  });
});

describe("Balance adjustments", () => {
  before(async () => {
    await startWithAccounts([
      { name: "Wallet", type: "cash", startCentavos: 50_000 },
      { name: "GCash", type: "eWallet" },
    ]);
    await openAccounts();
  });

  async function deleteEntryRow(position: number) {
    await entryRow(position).$('button[aria-label^="Delete "]').click();
    await dialog("Delete this balance adjustment?").waitForDisplayed();
    await button("Delete balance adjustment").click();
    await dialog("Delete this balance adjustment?").waitForExist({ reverse: true });
  }

  it("are listed on both pages, and can be deleted but not edited", async () => {
    await editAccount(1, { balance: "350" });

    await openHome();
    await expect(recentRow(1)).toHaveText(/Wallet\s*Balance adjustment\s*-₱150\.00/);
    await expect(recentRow(1).$("button")).not.toExist();
    await openIncomeExpense();
    await expect(entryRow(1)).toHaveText(/Wallet\s*Balance adjustment\s*-₱150\.00/);
    await expect(entryRow(1).$('button[aria-label^="Edit "]')).not.toExist();
    await expect(entryRow(1).$('button[aria-label^="Delete "]')).toBeDisplayed();
  });

  it("are undone by deleting them, after a question", async () => {
    await entryRow(1).$('button[aria-label^="Delete "]').click();
    await expect(dialog("Delete this balance adjustment?")).toHaveText(
      /Balance adjustment of -₱150\.00\s*Wallet/,
    );
    await button("Keep balance adjustment").click();
    await expect(entryRows()).toBeElementsArrayOfSize(2);

    await deleteEntryRow(1);

    await expect(confirmation()).toHaveText(
      /Successfully deleted\s*Balance adjustment\s*-₱150\.00\s*Wallet/,
    );
    await expect(entryRows()).toBeElementsArrayOfSize(1);
    await openHome();
    await expect(recentRows()).toBeElementsArrayOfSize(1);
    await expect(totalBalance()).toHaveText(/₱500\.00/);
    await openAccounts();
    await expect(accountRow(1)).toHaveText(/Wallet.*₱500\.00/s);
  });

  it("keep their account from being deleted until they are", async () => {
    await editAccount(2, { balance: "80" });
    await accountRow(2).$('button[aria-label^="Delete "]').click();
    await expect(dialog("This account cannot be deleted.")).toHaveText(
      expect.stringContaining("GCash is used by 1 balance adjustment. Delete it first."),
    );
    await button("Close").click();
    await dialog("This account cannot be deleted.").waitForExist({ reverse: true });
  });

  it("leave a negative balance when they are deleted after the money was spent", async () => {
    await openIncomeExpense();
    await logEntry({ amount: "80", category: "Food", account: "GCash" });

    await deleteEntryRow(2);

    await openAccounts();
    await expect(accountRow(2)).toHaveText(/GCash.*-₱80\.00/s);

    // With nothing left that uses it, the account can go
    await openIncomeExpense();
    await entryRow(1).$('button[aria-label^="Delete "]').click();
    await button("Delete entry").click();
    await dialog("Delete this entry?").waitForExist({ reverse: true });
    await openAccounts();
    await accountRow(2).$('button[aria-label^="Delete "]').click();
    await button("Delete account").click();
    await dialog("Delete this account?").waitForExist({ reverse: true });
    await expect(accountRow(2)).not.toExist();
  });
});
