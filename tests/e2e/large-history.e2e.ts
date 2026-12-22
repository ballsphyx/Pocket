import { browser, expect } from "@wdio/globals";
import { startWithExpenses } from "./support/app";
import {
  button,
  dialog,
  entryRow,
  entryRows,
  field,
  fillInEntry,
  openNewEntry,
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

describe("With 10,000 saved entries", () => {
  before(() => startWithExpenses(10_000));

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
});
