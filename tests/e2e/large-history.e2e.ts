import { browser, expect } from "@wdio/globals";
import { restartApp, startWithExpenses } from "./support/app";
import { isAppChosen } from "./support/paths";
import {
  button,
  dialog,
  entryRow,
  entryRows,
  field,
  fillInEntry,
  openIncomeExpense,
  openNewEntry,
  pocketName,
  recentRows,
  totalBalance,
} from "./support/screen";

/** Clicks a button, and returns how long the entries take to show the change. */
async function timeChange(
  clickButton: () => Promise<void>,
  expectedFirstRow: string,
) {
  const start = performance.now();
  await clickButton();
  await browser.waitUntil(
    async () => (await entryRow(1).getText()).includes(expectedFirstRow),
    { interval: 10, timeoutMsg: `The list never started with ${expectedFirstRow}` },
  );
  return performance.now() - start;
}

async function waitForBalance() {
  await browser.waitUntil(() => totalBalance().isExisting(), {
    interval: 10,
    timeoutMsg: "The balance never appeared",
  });
  await expect(totalBalance()).toHaveText(/-₱10,000\.00/);
}

describe("With 10,000 saved entries", () => {
  before(async () => {
    await startWithExpenses(10_000);
    await openIncomeExpense();
  });

  it("shows the newest 100", async () => {
    await expect(entryRows()).toBeElementsArrayOfSize(100);
  });

  // The times include the driver's own delays, so the app itself is faster
  it("shows a saved, edited, and deleted entry within a second", async () => {
    await openNewEntry();
    await fillInEntry({ amount: "5", category: "Food" });
    const saving = await timeChange(() => button("Save expense").click(), "₱5.00");
    await dialog("New entry").waitForExist({ reverse: true });

    await entryRow(1).$("button=Edit").click();
    await field("Amount").setValue("7");
    const editing = await timeChange(
      () => dialog("Edit entry").$("button=Save changes").click(),
      "₱7.00",
    );
    await dialog("Edit entry").waitForExist({ reverse: true });

    await entryRow(1).$("button=Delete").click();
    const deleting = await timeChange(
      () => dialog("Delete this entry?").$("button=Delete entry").click(),
      "₱1.00",
    );

    console.log("Milliseconds:", { saving, editing, deleting });
    for (const time of [saving, editing, deleting]) {
      expect(time).toBeLessThan(1_000);
    }
  });

  it("shows 100 more at a time", async () => {
    await button("Show more").click();

    await expect(entryRows()).toBeElementsArrayOfSize(200);
  });

  it("shows the home page within a second of choosing it", async () => {
    const start = performance.now();
    await pocketName().click();
    await waitForBalance();
    const opening = performance.now() - start;

    console.log("Milliseconds:", { opening });
    expect(opening).toBeLessThan(1_000);
    await expect(recentRows()).toBeElementsArrayOfSize(10);
  });

  // Most builds for tests are slower than the app that people get, so only a chosen one has a limit
  it(`shows the home page ${isAppChosen ? "within 2 seconds of" : "after"} starting`, async () => {
    const startedAt = await restartApp();
    await waitForBalance();
    const starting = performance.now() - startedAt;

    console.log("Milliseconds:", { starting });
    if (isAppChosen) {
      expect(starting).toBeLessThan(2_000);
    }
    await expect(recentRows()).toBeElementsArrayOfSize(10);
  });
});
