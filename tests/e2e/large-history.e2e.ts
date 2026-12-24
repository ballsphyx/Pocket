import { $, browser, expect } from "@wdio/globals";
import {
  restartApp,
  restartWithDatabaseBeforeBudgets,
  startWithLargeHistory,
  startWithOldDatabase,
} from "./support/app";
import { isAppChosen } from "./support/paths";
import {
  accountRow,
  accountRows,
  budgetRow,
  button,
  chooseOption,
  chooseType,
  dayFromToday,
  dialog,
  entryRow,
  entryRows,
  field,
  fillInBudget,
  fillInEntry,
  listBudgets,
  openAccounts,
  openBudgets,
  openEditAccount,
  openHome,
  openIncomeExpense,
  openNewAccount,
  openNewBudget,
  openNewEntry,
  pocketName,
  pressEscape,
  recentRows,
  totalBalance,
} from "./support/screen";

/** Clicks a button, and returns how long a row takes to show the change. */
async function timeChange(
  clickButton: () => Promise<void>,
  expectedText: string,
  findRow: () => ReturnType<typeof entryRow> = () => entryRow(1),
) {
  const start = performance.now();
  await clickButton();
  await browser.waitUntil(async () => (await findRow().getText()).includes(expectedText), {
    interval: 10,
    timeoutMsg: `The row never showed ${expectedText}`,
  });
  return performance.now() - start;
}

/**
 * Changes a field of the open form, and returns after how many milliseconds a text appears or changes. It is measured
 * in the window, because the driver alone needs longer than that.
 */
function timeInForm(selector: string, value: string, expected: RegExp) {
  return browser.execute(
    async (query: string, newValue: string, pattern: string) => {
      const form = document.querySelector("dialog[open]");
      const input = form?.querySelector<HTMLInputElement>(query);
      if (!form || !input) {
        throw new Error(`There is no ${query}`);
      }
      const find = () =>
        [...form.querySelectorAll("p")]
          .map(({ textContent }) => textContent ?? "")
          .find((text) => new RegExp(pattern).test(text));
      const before = find();
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      return new Promise<number>((resolve, reject) => {
        const start = performance.now();
        const observer = new MutationObserver(() => {
          const text = find();
          if (text !== undefined && text !== before) {
            observer.disconnect();
            resolve(performance.now() - start);
          }
        });
        observer.observe(form, { subtree: true, childList: true, characterData: true });
        setTimeout(() => reject(new Error(`Nothing said ${pattern}`)), 5_000);
        setValue?.call(input, newValue);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    },
    selector,
    value,
    expected.source,
  );
}

async function waitForBalance(expected: RegExp) {
  await browser.waitUntil(() => totalBalance().isExisting(), {
    interval: 10,
    timeoutMsg: "The balance never appeared",
  });
  await expect(totalBalance()).toHaveText(expected);
}

describe("With 10,000 entries, 1,000 transfers, 20 accounts, and 100 budgets", () => {
  before(async () => {
    await startWithLargeHistory();
    await openIncomeExpense();
  });

  it("shows the newest 100", async () => {
    await expect(entryRows()).toBeElementsArrayOfSize(100);
  });

  // The times include the driver's own delays, so the app itself is faster
  it("shows a saved, edited, and deleted entry within a second", async () => {
    await openNewEntry();
    await fillInEntry({ amount: "5", category: "Food", account: "Account 1" });
    const saving = await timeChange(() => button("Save expense").click(), "₱5.00");
    await dialog("New entry").waitForExist({ reverse: true });

    await entryRow(1).$('button[aria-label^="Edit "]').click();
    await field("Amount").setValue("7");
    const editing = await timeChange(
      () => dialog("Edit entry").$("button=Save changes").click(),
      "₱7.00",
    );
    await dialog("Edit entry").waitForExist({ reverse: true });

    await entryRow(1).$('button[aria-label^="Delete "]').click();
    const deleting = await timeChange(
      () => dialog("Delete this entry?").$("button=Delete entry").click(),
      "₱1.00",
    );

    console.log("Milliseconds:", { saving, editing, deleting });
    for (const time of [saving, editing, deleting]) {
      expect(time).toBeLessThan(1_000);
    }
  });

  it("shows a saved, edited, and deleted transfer within a second", async () => {
    await openNewEntry();
    await chooseType("Transfer");
    await field("Amount").setValue("5");
    await chooseOption("From", "Account 2");
    await chooseOption("To", "Account 3");
    const saving = await timeChange(() => button("Save transfer").click(), "Account 2 → Account 3");
    await dialog("New entry").waitForExist({ reverse: true });

    await entryRow(1).$('button[aria-label^="Edit "]').click();
    await field("Amount").setValue("7");
    const editing = await timeChange(
      () => dialog("Edit transfer").$("button=Save changes").click(),
      "₱7.00",
    );
    await dialog("Edit transfer").waitForExist({ reverse: true });

    await entryRow(1).$('button[aria-label^="Delete "]').click();
    const deleting = await timeChange(
      () => dialog("Delete this transfer?").$("button=Delete transfer").click(),
      "₱1.00",
    );

    console.log("Milliseconds:", { saving, editing, deleting });
    for (const time of [saving, editing, deleting]) {
      expect(time).toBeLessThan(1_000);
    }
  });

  it("shows an added, edited, and deleted account within a second", async () => {
    await openAccounts();
    await expect(accountRow(1)).toHaveText(/Account 1\s*₱10,000\.00/);
    await expect(accountRow(2)).toHaveText(/Account 2\s*₱19,000\.00/);
    await expect(accountRow(3)).toHaveText(/₱1,000\.00/);

    await openNewAccount();
    await field("Name").setValue("New");
    await dialog("New account").$("label=Cash").click();
    const adding = await timeChange(() => button("Save account").click(), "New", () => accountRow(21));
    await dialog("New account").waitForExist({ reverse: true });

    await accountRow(1).$('button[aria-label^="Edit "]').click();
    await field("Name").setValue("Renamed");
    const editing = await timeChange(() => button("Save changes").click(), "Renamed", () =>
      accountRow(1),
    );
    await dialog("Edit account").waitForExist({ reverse: true });

    await accountRow(21).$('button[aria-label^="Delete "]').click();
    const start = performance.now();
    await button("Delete account").click();
    await browser.waitUntil(async () => (await accountRows().length) === 20, { interval: 10 });
    const deleting = performance.now() - start;

    console.log("Milliseconds:", { adding, editing, deleting });
    for (const time of [adding, editing, deleting]) {
      expect(time).toBeLessThan(1_000);
    }
    await openIncomeExpense();
  });

  it("shows a changed balance and its deleted adjustment within a second", async () => {
    await openAccounts();
    await openEditAccount(2);
    await field("Balance").setValue("5");
    const changing = await timeChange(() => button("Save changes").click(), "₱5.00", () =>
      accountRow(2),
    );
    await dialog("Edit account").waitForExist({ reverse: true });

    await openIncomeExpense();
    await expect(entryRow(1)).toHaveText(/Balance adjustment\s*-₱18,995\.00/);
    await entryRow(1).$('button[aria-label^="Delete "]').click();
    const deleting = await timeChange(() => button("Delete balance adjustment").click(), "₱1.00");

    console.log("Milliseconds:", { changing, deleting });
    for (const time of [changing, deleting]) {
      expect(time).toBeLessThan(1_000);
    }
  });

  it("shows an added, edited, and deleted budget within a second", async () => {
    await openBudgets();
    await openNewBudget();
    await fillInBudget({
      name: "New",
      expectedIncome: "5",
      planned: [{ category: "Food", amount: "5" }],
    });
    const adding = await timeChange(() => button("Save budget").click(), "₱5.00", () =>
      budgetRow("New"),
    );
    await dialog("New budget").waitForExist({ reverse: true });

    await budgetRow("New").$('button[aria-label^="Edit "]').click();
    await fillInBudget({ expectedIncome: "7" });
    const editing = await timeChange(() => button("Save changes").click(), "₱7.00", () =>
      budgetRow("New"),
    );
    await dialog("Edit budget").waitForExist({ reverse: true });

    await budgetRow("New").$('button[aria-label^="Delete "]').click();
    const start = performance.now();
    await button("Delete budget").click();
    await browser.waitUntil(async () => !(await listBudgets()).includes("New"), { interval: 10 });
    const deleting = performance.now() - start;

    console.log("Milliseconds:", { adding, editing, deleting });
    for (const time of [adding, editing, deleting]) {
      expect(time).toBeLessThan(1_000);
    }
  });

  it(`follows a date and an amount in the form${isAppChosen ? " within 0.1 seconds" : ""}`, async () => {
    await openNewBudget();
    await fillInBudget({ startDate: dayFromToday(0), expectedIncome: "500" });
    await expect($("p=₱500.00 left to plan")).toBeDisplayed();

    const days = await timeInForm("input[type=date]", "2020-01-01", / days/);
    const totals = await timeInForm("fieldset fieldset input[inputmode]", "100", /400\.00 left to plan/);

    console.log("Milliseconds:", { days, totals });
    if (isAppChosen) {
      expect(days).toBeLessThan(100);
      expect(totals).toBeLessThan(100);
    }
    await pressEscape();
    await button("Discard changes").click();
    await dialog("New budget").waitForExist({ reverse: true });
    await openIncomeExpense();
  });

  it("shows 100 more at a time", async () => {
    await button("Show more").click();

    await expect(entryRows()).toBeElementsArrayOfSize(200);
  });

  it("shows the home page within a second of choosing it", async () => {
    const start = performance.now();
    await pocketName().click();
    await waitForBalance(/₱30,000\.00/);
    const opening = performance.now() - start;

    console.log("Milliseconds:", { opening });
    expect(opening).toBeLessThan(1_000);
    await expect(recentRows()).toBeElementsArrayOfSize(10);
  });

  // Most builds for tests are slower than the app that people get, so only a chosen one has a limit
  it(`shows the home page ${isAppChosen ? "within 2 seconds of" : "after"} starting`, async () => {
    const startedAt = await restartApp();
    await waitForBalance(/₱30,000\.00/);
    const starting = performance.now() - startedAt;

    console.log("Milliseconds:", { starting });
    if (isAppChosen) {
      expect(starting).toBeLessThan(2_000);
    }
    await expect(recentRows()).toBeElementsArrayOfSize(10);
  });

  it(`shows it ${isAppChosen ? "within 2 seconds of" : "after"} the first start with data from before budgets`, async () => {
    const startedAt = await restartWithDatabaseBeforeBudgets();
    await waitForBalance(/₱30,000\.00/);
    const starting = performance.now() - startedAt;

    console.log("Milliseconds:", { starting });
    if (isAppChosen) {
      expect(starting).toBeLessThan(2_000);
    }
    await openBudgets();
    expect(await listBudgets()).toEqual([]);
    await openHome();
  });
});

describe("The first start with 10,000 entries from before accounts existed", () => {
  it(`shows the home page${isAppChosen ? " within 2 seconds" : ""}`, async () => {
    const startedAt = await startWithOldDatabase(
      `WITH RECURSIVE numbers (number) AS (
         SELECT 0 UNION ALL SELECT number + 1 FROM numbers WHERE number + 1 < 10000
       )
       INSERT INTO entries (entry_type, amount_centavos, category, occurred_at)
       SELECT 'expense', 100, 'food',
              strftime('%Y-%m-%dT%H:%M', '2026-11-01', '+' || number || ' minutes')
       FROM numbers;`,
    );
    await waitForBalance(/-₱10,000\.00/);
    const starting = performance.now() - startedAt;

    console.log("Milliseconds:", { starting });
    if (isAppChosen) {
      expect(starting).toBeLessThan(2_000);
    }
    await expect(recentRows()).toBeElementsArrayOfSize(10);
  });
});
