import { browser, expect } from "@wdio/globals";
import { startWithExpenses } from "./support/app";
import {
  button,
  chooseOption,
  dialog,
  dialogField,
  entryRow,
  entryRows,
  field,
  totalBalance,
} from "./support/screen";

/** Clicks a button, and returns how long the entries and the balance take to show the change. */
async function timeChange(
  clickButton: () => Promise<void>,
  expected: { firstRow: string; balance: string },
) {
  const start = performance.now();
  await clickButton();
  await browser.waitUntil(
    async () =>
      (await entryRow(1).getText()).includes(expected.firstRow) &&
      (await totalBalance().getText()).includes(expected.balance),
    { interval: 10, timeoutMsg: `The screen never showed ${JSON.stringify(expected)}` },
  );
  return performance.now() - start;
}

describe("With 10,000 saved entries", () => {
  before(() => startWithExpenses(10_000));

  it("shows the newest 100 and the balance of all", async () => {
    await expect(totalBalance()).toHaveText(/-₱10,000\.00/);
    await expect(entryRows()).toBeElementsArrayOfSize(100);
  });

  // The times include the driver's own delays, so the app itself is faster
  it("shows a saved, edited, and deleted entry within a second", async () => {
    await field("Amount").setValue("5");
    await chooseOption("Category", "Food");
    const saving = await timeChange(() => button("Save expense").click(), {
      firstRow: "₱5.00",
      balance: "-₱10,005.00",
    });

    await entryRow(1).$("button=Edit").click();
    await dialogField("Amount").setValue("7");
    const editing = await timeChange(
      () => dialog("Edit entry").$("button=Save changes").click(),
      { firstRow: "₱7.00", balance: "-₱10,007.00" },
    );

    await entryRow(1).$("button=Delete").click();
    const deleting = await timeChange(
      () => dialog("Delete this entry?").$("button=Delete entry").click(),
      { firstRow: "₱1.00", balance: "-₱10,000.00" },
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
