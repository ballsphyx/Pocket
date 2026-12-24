import { $, $$, expect } from "@wdio/globals";
import { restartApp, startWithAccounts, startWithExpenses, startWithoutEntries } from "./support/app";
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
  fillInEntry,
  logEntry,
  logTransfer,
  openAccounts,
  openHome,
  openIncomeExpense,
  openNewEntry,
  pressEscape,
  recentRow,
  recentRows,
  totalBalance,
} from "./support/screen";

/** Checks the balances of "BPI" and "Wallet", and that they still have ₱5,200.00 together. */
async function expectBalances(bpi: string, wallet: string) {
  await openAccounts();
  await expect(accountRow(1)).toHaveText(expect.stringContaining(`BPI${bpi}`));
  await expect(accountRow(2)).toHaveText(expect.stringContaining(`Wallet${wallet}`));
  await openHome();
  await expect(totalBalance()).toHaveText(/₱5,200\.00/);
  await openIncomeExpense();
}

async function closeWithoutSaving() {
  await pressEscape();
  await dialog("Discard your changes?").$("button=Discard changes").click();
  await dialog("New entry").waitForExist({ reverse: true });
}

describe("Transfers between two accounts", () => {
  before(async () => {
    await startWithAccounts([
      { name: "BPI", type: "bank" },
      { name: "Wallet", type: "cash" },
    ]);
    await openIncomeExpense();
    const start = { type: "Income", category: "Salary", date: "2026-01-01", time: "08:00" } as const;
    await logEntry({ ...start, amount: "5000", account: "BPI" });
    await logEntry({ ...start, amount: "200", account: "Wallet" });
  });

  it("changes both balances, keeps the Total Balance, and confirms it", async () => {
    await logTransfer({
      amount: "1000",
      from: "BPI",
      to: "Wallet",
      note: "For the week",
      date: "2026-01-03",
      time: "09:00",
    });

    await expect(confirmation()).toHaveText(/Successfully logged.*Transfer ₱1,000\.00.*BPI → Wallet/s);
    await expectBalances("₱4,000.00", "₱1,200.00");
  });

  it("is listed between entries by its date and time, with everything about it", async () => {
    await logEntry({
      amount: "0.01",
      category: "Food",
      account: "Wallet",
      date: "2026-01-02",
      time: "20:00",
    });
    await logEntry({
      type: "Income",
      amount: "0.01",
      category: "Gifts",
      account: "Wallet",
      date: "2026-01-03",
      time: "10:00",
    });

    await expect(entryRow(1)).toHaveText(/Gifts/);
    await expect(entryRow(2)).toHaveText(
      /BPI → Wallet.*Transfer.*₱1,000\.00.*For the week.*Jan 3, 2026, 9:00 AM/s,
    );
    await expect(entryRow(3)).toHaveText(/Food/);
  });

  it("points out each account and amount that is missing, and keeps the rest", async () => {
    await openNewEntry();
    await chooseType("Transfer");
    await field("Note").setValue("Kept");
    await button("Save transfer").click();

    await expect($("p=Enter an amount.")).toBeDisplayed();
    await expect($("p=Choose the account the money comes from.")).toBeDisplayed();
    await expect($("p=Choose the account the money goes to.")).toBeDisplayed();
    await expect(field("Amount")).toBeFocused();

    await field("Amount").setValue("5");
    await chooseOption("From", "BPI");
    await chooseOption("To", "BPI");
    await button("Save transfer").click();

    await expect(
      $("p=Choose a different account from the one the money comes from."),
    ).toBeDisplayed();
    await expect(field("To")).toBeFocused();
    await expect(field("Note")).toHaveValue("Kept");
    await expect(field("Amount")).toHaveValue("5");
    await expect(entryRows()).toBeElementsArrayOfSize(5);
    await closeWithoutSaving();
  });

  it("can take everything that an account has, but no more", async () => {
    await openNewEntry();
    await chooseType("Transfer");
    await field("Amount").setValue("1200.01");
    await chooseOption("From", "Wallet");
    await chooseOption("To", "BPI");
    await button("Save transfer").click();

    await expect(
      $("p=This is more than the account has. Enter ₱1,200.00 or less, or choose another account."),
    ).toBeDisplayed();
    await expect(field("Amount")).toBeFocused();
    await expect(entryRows()).toBeElementsArrayOfSize(5);

    await field("Amount").setValue("1200");
    await button("Save transfer").click();
    await dialog("New entry").waitForExist({ reverse: true });
    await expectBalances("₱5,200.00", "₱0.00");
  });

  it("cannot come from an empty account, but can go to one", async () => {
    const message = $("p=This account is empty. Choose another one, or log income to it first.");
    await openNewEntry();
    await chooseType("Transfer");
    await field("Amount").setValue("5");
    await chooseOption("To", "Wallet");
    await expect(message).not.toBeExisting();

    await chooseOption("From", "Wallet");
    await expect(message).toBeDisplayed();
    await chooseOption("To", "BPI");
    await button("Save transfer").click();

    await expect(field("From")).toBeFocused();
    await expect(message).toBeDisplayed();
    await expect(entryRows()).toBeElementsArrayOfSize(6);
    await closeWithoutSaving();
  });

  it("corrects both balances when it is edited, also after a restart", async () => {
    await entryRow(1).$('button[aria-label^="Edit "]').click();
    await expect(dialog("Edit transfer")).toBeDisplayed();
    await field("Amount").setValue("100");
    await dialog("Edit transfer").$("button=Save changes").click();
    await dialog("Edit transfer").waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/Successfully updated.*Transfer ₱100\.00/s);
    await expectBalances("₱4,100.00", "₱1,100.00");

    await restartApp();
    await expectBalances("₱4,100.00", "₱1,100.00");
  });

  it("corrects both balances when it is deleted, after a question that shows both", async () => {
    await entryRow(1).$('button[aria-label^="Delete "]').click();
    const question = dialog("Delete this transfer?");
    await expect(question).toHaveText(/Transfer of ₱100\.00.*Wallet → BPI/s);
    await question.$("button=Keep transfer").click();
    await question.waitForExist({ reverse: true });
    await expect(entryRow(1)).toHaveText(/Wallet → BPI/);

    await entryRow(1).$('button[aria-label^="Delete "]').click();
    await question.$("button=Delete transfer").click();
    await question.waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/Successfully deleted.*Wallet → BPI/s);
    await expectBalances("₱4,000.00", "₱1,200.00");
  });

  it("takes over the account and other values of an expense, but not its category", async () => {
    await openNewEntry();
    await fillInEntry({ amount: "500", category: "Food", account: "BPI", note: "Cash" });

    await chooseType("Transfer");

    await expect(field("Category")).not.toBeExisting();
    await expect(field("From")).toHaveValue("1");
    await expect(field("To")).toHaveValue("");
    await expect(field("Amount")).toHaveValue("500");
    await expect(field("Note")).toHaveValue("Cash");
  });

  it("gives its From account to income, and forgets To", async () => {
    await chooseOption("To", "Wallet");

    await chooseType("Income");

    await expect(field("Account")).toHaveValue("1");
    await expect(field("Category")).toHaveValue("");
    await expect(field("Amount")).toHaveValue("500");
    await expect(field("To")).not.toBeExisting();
    await chooseType("Transfer");
    await expect(field("To")).toHaveValue("");
    await closeWithoutSaving();
  });

  it("cannot become an entry, and an entry cannot become a transfer", async () => {
    for (const [position, title, choices] of [
      [1, "Edit entry", 2],
      [2, "Edit transfer", 0],
      [3, "Edit entry", 2],
    ] as const) {
      await entryRow(position).$('button[aria-label^="Edit "]').click();
      await dialog(title).waitForDisplayed();
      await expect($$('dialog[open] input[type="radio"]')).toBeElementsArrayOfSize(choices);
      await expect(dialog(title).$("label=Transfer")).not.toBeExisting();
      await pressEscape();
      await dialog(title).waitForExist({ reverse: true });
    }
  });
});

describe("A transfer after 10 entries", () => {
  it("is first on the home page, where the entry added first is no longer listed", async () => {
    await startWithExpenses(10, 100, 10_000);
    await expect(recentRow(10)).toHaveText(/Nov 1, 2026, 12:00 AM/);
    await openAccounts();
    await addAccount({ name: "GCash", type: "E-wallet" });
    await openIncomeExpense();

    await logTransfer({ amount: "50", from: "Wallet", to: "GCash" });

    await openHome();
    await expect(recentRows()).toBeElementsArrayOfSize(10);
    await expect(recentRow(1)).toHaveText(/Wallet → GCash.*Transfer.*₱50\.00/s);
    await expect(recentRow(10)).not.toHaveText(/Nov 1, 2026, 12:00 AM/);
  });
});

describe("With only one account", () => {
  it("cannot be chosen, and the form says why", async () => {
    await startWithoutEntries();
    await openIncomeExpense();
    await openNewEntry();

    await expect(dialog("New entry").$("label=Transfer").$("input")).toBeDisabled();
    await expect($("p=To log a transfer, you need at least two accounts.")).toBeDisplayed();
  });
});
