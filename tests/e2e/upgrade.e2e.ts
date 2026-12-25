import { $, expect } from "@wdio/globals";
import {
  changeDatabase,
  restartWithDatabaseBeforeBudgets,
  restartWithDatabaseBeforeLightMode,
  restartWithDatabaseBeforeLoans,
  restartWithDatabaseBeforeSakuraMode,
  startWithAccounts,
  startWithOldDatabase,
} from "./support/app";
import {
  accountRow,
  accountRows,
  accountsPanel,
  addBudget,
  addLoan,
  budgetsPanel,
  button,
  dayFromToday,
  chooseLook,
  editAccount,
  entryRow,
  entryRows,
  expectLook,
  logEntry,
  loansPanel,
  logTransfer,
  openAccounts,
  openBudgets,
  openHome,
  openIncomeExpense,
  openLoans,
  totalBalance,
} from "./support/screen";

const OLD_ENTRIES = `INSERT INTO entries
    (entry_type, amount_centavos, category, note, occurred_at)
  VALUES
    ('income', 200000, 'salary', NULL, '2026-11-01T09:00'),
    ('expense', 1250, 'food', 'Lunch with Sam', '2026-11-02T12:30');`;

async function expectEverythingInCash() {
  await openHome();
  await expect(totalBalance()).toHaveText(/₱1,987\.50/);

  await openAccounts();
  await expect(accountRows()).toBeElementsArrayOfSize(1);
  await expect(accountRow(1)).toHaveText(/Cash\s*₱1,987\.50\s*Cash/);

  await openIncomeExpense();
  await expect(entryRows()).toBeElementsArrayOfSize(2);
  await expect(entryRow(1)).toHaveText(/Food.*₱12\.50.*Lunch with Sam.*Cash.*Nov 2, 2026, 12:30 PM/s);
  await expect(entryRow(2)).toHaveText(/Salary.*₱2,000\.00.*Cash.*Nov 1, 2026, 9:00 AM/s);
}

describe("Opening entries from before accounts existed", () => {
  it("puts them all in one account named Cash, with the same Total Balance", async () => {
    await startWithOldDatabase(OLD_ENTRIES);

    await expectEverythingInCash();
  });

  it("gives no account to someone without entries", async () => {
    await startWithOldDatabase("");

    await openAccounts();

    await expect(accountsPanel()).toHaveText(/You have no accounts yet\./);
  });

  it("shows an error on every page when that fails, and works when tried again", async () => {
    await startWithOldDatabase(`${OLD_ENTRIES} CREATE TABLE accounts (in_the_way TEXT);`);

    for (const open of [openHome, openIncomeExpense, openAccounts]) {
      await open();
      await expect($('[role="alert"]')).toHaveText(/could not be opened/);
      await expect(button("Try again")).toBeDisplayed();
      await expect(button("Log")).not.toBeExisting();
      await expect(button("Go to Accounts")).not.toBeExisting();
    }

    changeDatabase("DROP TABLE accounts");
    await button("Try again").click();

    await expect(accountRows()).toBeElementsArrayOfSize(1);
    await expectEverythingInCash();
  });
});

async function readEverything() {
  await openHome();
  const total = await totalBalance().getText();
  await openAccounts();
  const accounts = await accountRows().map((row) => row.getText());
  await openIncomeExpense();
  return { total, accounts, entries: await entryRows().map((row) => row.getText()) };
}

describe("Opening data from before budgets existed", () => {
  it("shows everything as it was, and no budgets", async () => {
    await startWithAccounts([
      { name: "Wallet", type: "cash", startCentavos: 100_000 },
      { name: "GCash", type: "eWallet" },
    ]);
    await openIncomeExpense();
    await logEntry({ amount: "12.50", category: "Food", account: "Wallet", note: "Lunch" });
    await logTransfer({ amount: "500", from: "Wallet", to: "GCash" });
    await openAccounts();
    await editAccount(2, { balance: "350" });
    const before = await readEverything();
    expect(before.entries).toHaveLength(4);

    await restartWithDatabaseBeforeBudgets();

    expect(await readEverything()).toEqual(before);
    await openBudgets();
    await expect(budgetsPanel()).toHaveText(/You have no budgets yet\./);
  });
});

describe("Opening data from before loans existed", () => {
  it("shows everything as it was, and no loans", async () => {
    await startWithAccounts([
      { name: "Wallet", type: "cash", startCentavos: 100_000 },
      { name: "GCash", type: "eWallet" },
    ]);
    await openIncomeExpense();
    await logEntry({ amount: "12.50", category: "Food", account: "Wallet", note: "Lunch" });
    await logTransfer({ amount: "500", from: "Wallet", to: "GCash" });
    await openAccounts();
    await editAccount(2, { balance: "350" });
    await openBudgets();
    await addBudget({
      name: "This month",
      expectedIncome: "1000",
      planned: [{ category: "Food", amount: "100" }],
    });
    const budgets = await budgetsPanel().getText();
    expect(budgets).toMatch(/₱12\.50 of ₱100\.00 spent/);
    const before = await readEverything();
    expect(before.entries).toHaveLength(4);

    await restartWithDatabaseBeforeLoans();

    expect(await readEverything()).toEqual(before);
    await openBudgets();
    expect(await budgetsPanel().getText()).toBe(budgets);
    await openLoans();
    await expect(loansPanel()).toHaveText(/You have no loans yet\./);
  });
});

describe("Opening data from before the look could be chosen", () => {
  it("shows everything as it was, dark, and in the theme that was chosen if there was one", async () => {
    await startWithAccounts([
      { name: "Wallet", type: "cash", startCentavos: 100_000 },
      { name: "GCash", type: "eWallet" },
    ]);
    await openIncomeExpense();
    await logEntry({ amount: "12.50", category: "Food", account: "Wallet", note: "Lunch" });
    await openLoans();
    await addLoan({
      kind: "installment",
      name: "Home Credit",
      bill: "10",
      totalPayments: "2",
      nextDueDate: dayFromToday(5),
    });
    const loans = await loansPanel().getText();
    expect(loans).toMatch(/Home Credit/);
    await openBudgets();
    await addBudget({
      name: "This month",
      expectedIncome: "1000",
      planned: [{ category: "Food", amount: "100" }],
    });
    const budgets = await budgetsPanel().getText();
    const before = await readEverything();
    await chooseLook({ mode: "light", theme: "sakura" });

    for (const [restart, theme] of [
      [restartWithDatabaseBeforeLightMode, "sakura"],
      [restartWithDatabaseBeforeSakuraMode, "standard"],
    ] as const) {
      await restart();

      await expectLook({ mode: "dark", theme });
      expect(await readEverything()).toEqual(before);
      await openBudgets();
      expect(await budgetsPanel().getText()).toBe(budgets);
      await openLoans();
      expect(await loansPanel().getText()).toBe(loans);
    }
  });
});
