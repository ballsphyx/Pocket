import { $, expect } from "@wdio/globals";
import { changeDatabase, startWithOldDatabase } from "./support/app";
import {
  accountRow,
  accountRows,
  accountsPanel,
  button,
  entryRow,
  entryRows,
  openAccounts,
  openHome,
  openIncomeExpense,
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
