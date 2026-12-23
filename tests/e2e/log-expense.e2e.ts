import { $, expect } from "@wdio/globals";
import {
  restartApp,
  startWithAccounts,
  startWithoutAccounts,
  startWithoutEntries,
} from "./support/app";
import {
  accountRow,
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
  openAccounts,
  openHome,
  openIncomeExpense,
  openNewEntry,
  pressEscape,
  recentRow,
  totalBalance,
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
    await pressEscape();
    await dialog("New entry").waitForExist({ reverse: true });
    await logEntry({ type: "Income", amount: "5000", category: "Salary" });
    await openNewEntry();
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
    await expect(entryRows()).toBeElementsArrayOfSize(2);
  });

  it("still lists the expense, unchanged, after a restart", async () => {
    const textBefore = await entryRow(1).getText();

    await restartApp();
    await openIncomeExpense();

    await expect(entryRows()).toBeElementsArrayOfSize(2);
    await expect(entryRow(1)).toHaveText(textBefore);
  });
});

describe("Logging an expense to an account", () => {
  before(async () => {
    await startWithAccounts([
      { name: "Wallet", type: "cash" },
      { name: "GCash", type: "eWallet" },
    ]);
    await openIncomeExpense();
    await logEntry({ type: "Income", amount: "500", category: "Salary", account: "Wallet" });
    await logEntry({ type: "Income", amount: "1000", category: "Salary", account: "GCash" });
  });

  it("asks for an account when there is more than one, and keeps the values", async () => {
    await openNewEntry();
    await fillInEntry({ amount: "120", category: "Food", note: "Lunch" });
    await expect(field("Account")).toHaveValue("");

    await button("Save expense").click();

    await expect($("p=Choose an account.")).toBeDisplayed();
    await expect(field("Account")).toBeFocused();
    await expect(field("Amount")).toHaveValue("120");
    await expect(field("Note")).toHaveValue("Lunch");
    await expect(entryRows()).toBeElementsArrayOfSize(2);
  });

  it("changes only the balance of that account and the Total Balance", async () => {
    await fillInEntry({ amount: "120", category: "Food", account: "Wallet" });
    await button("Save expense").click();
    await dialog("New entry").waitForExist({ reverse: true });

    await openAccounts();
    await expect(accountRow(1)).toHaveText(/Wallet.*₱380\.00/s);
    await expect(accountRow(2)).toHaveText(/GCash.*₱1,000\.00/s);
    await openHome();
    await expect(totalBalance()).toHaveText(/₱1,380\.00/);
  });

  it("shows the account in both lists", async () => {
    await expect(recentRow(1)).toHaveText(/Food.*Wallet/s);
    await expect(recentRow(2)).toHaveText(/Salary.*GCash/s);

    await openIncomeExpense();
    await expect(entryRow(1)).toHaveText(/Food.*Wallet/s);
    await expect(entryRow(2)).toHaveText(/Salary.*GCash/s);
  });
});

describe("Logging an expense to an account without enough money", () => {
  const EMPTY = "This account is empty. Choose another one, or log income to it first.";

  before(async () => {
    await startWithAccounts([
      { name: "Wallet", type: "cash", startCentavos: 1_000 },
      { name: "BPI", type: "bank" },
    ]);
    await openIncomeExpense();
  });

  it("says that an empty account is empty as soon as it is chosen, and does not save", async () => {
    await openNewEntry();
    await fillInEntry({ amount: "5", category: "Food", account: "BPI", note: "Lunch" });
    await expect($(`p=${EMPTY}`)).toBeDisplayed();

    await button("Save expense").click();

    await expect(field("Account")).toBeFocused();
    await expect($(`p=${EMPTY}`)).toBeDisplayed();
    await expect(dialog("New entry")).toBeDisplayed();
    await expect(field("Amount")).toHaveValue("5");
    await expect(field("Note")).toHaveValue("Lunch");
    await expect(entryRows()).toBeElementsArrayOfSize(1);
  });

  it("does not save more than another account has", async () => {
    await chooseOption("Account", "Wallet");
    await expect($(`p=${EMPTY}`)).not.toBeExisting();
    await field("Amount").setValue("10.01");

    await button("Save expense").click();

    await expect(
      $("p=This is more than the account has. Enter ₱10.00 or less, or choose another account."),
    ).toBeDisplayed();
    await expect(field("Amount")).toBeFocused();
    await expect(entryRows()).toBeElementsArrayOfSize(1);
  });

  it("saves everything that it has, after which it is empty too", async () => {
    await field("Amount").setValue("10");
    await button("Save expense").click();
    await dialog("New entry").waitForExist({ reverse: true });
    await expect(entryRow(1)).toHaveText(/Food.*Expense.*₱10\.00.*Lunch.*Wallet/s);

    await openNewEntry();
    await chooseOption("Account", "Wallet");
    await expect($(`p=${EMPTY}`)).toBeDisplayed();
  });

  it("accepts income for it, and then an expense", async () => {
    await chooseType("Income");
    await expect($(`p=${EMPTY}`)).not.toBeExisting();
    await fillInEntry({ type: "Income", amount: "50", category: "Gifts", account: "BPI" });
    await button("Save income").click();
    await dialog("New entry").waitForExist({ reverse: true });

    await logEntry({ amount: "20", category: "Food", account: "BPI" });

    await openAccounts();
    await expect(accountRow(1)).toHaveText(/Wallet\s*₱0\.00/);
    await expect(accountRow(2)).toHaveText(/BPI\s*₱30\.00/);
    await openHome();
    await expect(totalBalance()).toHaveText(/₱30\.00/);
  });
});

describe("Logging without an account", () => {
  before(async () => {
    await startWithoutAccounts();
    await openIncomeExpense();
  });

  it("is not possible, and leads to the Accounts page", async () => {
    await expect($("p=You need an account before you can log an entry.")).toBeDisplayed();
    await expect(button("Log")).not.toBeExisting();

    await button("Go to Accounts").click();

    await expect($("h1")).toHaveText("Accounts");
    await expect($("main")).toBeFocused();
  });
});
