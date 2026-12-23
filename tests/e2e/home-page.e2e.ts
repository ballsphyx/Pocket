import { $, browser, expect } from "@wdio/globals";
import { formatDateTime } from "../../src/format/date-time";
import { restartApp, startWithExpenses, startWithoutEntries } from "./support/app";
import {
  button,
  confirmation,
  dialog,
  entryRow,
  field,
  logEntry,
  measure,
  openHome,
  openIncomeExpense,
  pocketName,
  recentRow,
  recentRows,
  setWindowSize,
  totalBalance,
} from "./support/screen";

/** The height of an element's text, in lines. */
function countLines(selector: string) {
  return browser.execute((query: string) => {
    const element = document.querySelector(query);
    if (!element) {
      throw new Error(`There is no ${query}`);
    }
    return Math.round(
      element.getBoundingClientRect().height /
        Number.parseFloat(getComputedStyle(element).lineHeight),
    );
  }, selector);
}

describe("The home page", () => {
  describe("without entries", () => {
    before(startWithoutEntries);

    it("shows zero and where to start", async () => {
      await expect(totalBalance()).toHaveText(/₱0\.00/);
      await expect(
        $("p=Nothing here yet. Open Income/Expense to log your first entry."),
      ).toBeDisplayed();
    });

    it("lists the entries added so far, with everything about them", async () => {
      await openIncomeExpense();
      await logEntry({ type: "Income", amount: "2000", category: "Salary" });
      await logEntry({
        amount: "12.50",
        category: "Food",
        note: "Lunch with Sam",
        date: "2026-01-31",
        time: "18:30",
      });

      await openHome();

      await expect(totalBalance()).toHaveText(/₱1,987\.50/);
      await expect(recentRows()).toBeElementsArrayOfSize(2);
      await expect(recentRow(1)).toHaveText(/Food.*Expense.*₱12\.50.*Lunch with Sam/s);
      await expect(recentRow(1)).toHaveText(
        expect.stringContaining(formatDateTime("2026-01-31T18:30")),
      );
      await expect(recentRow(2)).toHaveText(/Salary.*Income.*₱2,000\.00/s);
      await expect($('section[aria-label="Recently added"] button')).not.toBeExisting();
    });

    it("shows a negative balance", async () => {
      await openIncomeExpense();
      await logEntry({ amount: "1987.50", category: "Housing", date: "2026-02-01", time: "08:00" });
      // The income was less than what is already spent
      await entryRow(1).$("button=Edit").click();
      await field("Amount").setValue("1970");
      await dialog("Edit entry").$("button=Save changes").click();
      await dialog("Edit entry").waitForExist({ reverse: true });

      await openHome();

      await expect(totalBalance()).toHaveText(/-₱30\.00/);
    });

    it("shortens a long note to 2 lines, which Income/Expense shows in full", async () => {
      await openIncomeExpense();
      await logEntry({
        type: "Income",
        amount: "1",
        category: "Gifts",
        note: "A long note about dinner. ".repeat(20).slice(0, 499).padEnd(500, "."),
      });
      expect(await countLines('section[aria-label="Entries"] li p.whitespace-pre-line')).toBeGreaterThan(2);

      await openHome();

      expect(await countLines('section[aria-label="Recently added"] li p.whitespace-pre-line')).toBe(2);
    });
  });

  describe("with ₱100.00 and then 12 expenses of ₱1.00", () => {
    before(() => startWithExpenses(12, 100, 10_000));

    it("opens with the balance of them all and the 10 added last", async () => {
      await expect(totalBalance()).toHaveText(/₱88\.00/);
      await expect(recentRows()).toBeElementsArrayOfSize(10);
      await expect(recentRow(1)).toHaveText(
        expect.stringContaining(formatDateTime("2026-11-01T00:11")),
      );
      await expect(recentRow(10)).toHaveText(
        expect.stringContaining(formatDateTime("2026-11-01T00:02")),
      );
    });

    it("lists an entry dated last year first", async () => {
      await openIncomeExpense();
      await logEntry({ amount: "5", category: "Food", date: "2025-01-31", time: "08:00" });

      await openHome();

      await expect(totalBalance()).toHaveText(/₱83\.00/);
      await expect(recentRows()).toBeElementsArrayOfSize(10);
      await expect(recentRow(1)).toHaveText(
        expect.stringContaining(formatDateTime("2025-01-31T08:00")),
      );
      await expect(recentRow(10)).toHaveText(
        expect.stringContaining(formatDateTime("2026-11-01T00:03")),
      );
    });

    it("shows an edited entry in the same place", async () => {
      await openIncomeExpense();
      // The newest by date is the second by when it was added
      await entryRow(1).$("button=Edit").click();
      await field("Amount").setValue("3");
      await dialog("Edit entry").$("button=Save changes").click();
      await dialog("Edit entry").waitForExist({ reverse: true });

      await openHome();

      await expect(totalBalance()).toHaveText(/₱81\.00/);
      await expect(recentRow(2)).toHaveText(/₱3\.00/);
    });

    it("no longer shows a deleted entry", async () => {
      await openIncomeExpense();
      await entryRow(1).$("button=Delete").click();
      await dialog("Delete this entry?").$("button=Delete entry").click();
      await dialog("Delete this entry?").waitForExist({ reverse: true });

      await openHome();

      await expect(totalBalance()).toHaveText(/₱84\.00/);
      await expect(recentRows()).toBeElementsArrayOfSize(10);
      await expect(recentRow(2)).toHaveText(
        expect.stringContaining(formatDateTime("2026-11-01T00:10")),
      );
    });

    it("shows the same after a restart", async () => {
      const readRows = () => recentRows().map((row) => row.getText());
      const before = await readRows();

      await restartApp();

      await expect(totalBalance()).toHaveText(/₱84\.00/);
      expect(await readRows()).toEqual(before);
    });
  });

  describe("at every window size", () => {
    before(() => startWithExpenses(12));

    for (const [width, height] of [
      [1000, 760],
      [1700, 900],
    ] as const) {
      it(`fills a window of ${width} by ${height} pixels with the bar and the page`, async () => {
        await setWindowSize(width, height);
        await openHome();
        const [bar, page, balance, cards, list] = await measure(
          "nav",
          "main",
          'section[aria-label="Total Balance"]',
          'main ul[aria-label="Accounts"]',
          'section[aria-label="Recently added"]',
        );

        expect(bar).toMatchObject({ left: 0, top: 0, bottom: height });
        expect(page).toMatchObject({ left: bar?.right, right: width, top: 0, bottom: height });
        // Only the page's own margin is around its panels
        const left = (bar?.right ?? 0) + 16;
        expect(balance).toMatchObject({ left, top: 16 });
        expect(cards).toMatchObject({ right: width - 16, top: 16 });
        expect(list).toMatchObject({ left, right: width - 16 });

        await openIncomeExpense();
        const [entries] = await measure('section[aria-label="Entries"]');
        expect(entries).toMatchObject({
          left: (bar?.right ?? 0) + 16,
          right: width - 16,
          top: 16,
          bottom: height - 16,
        });
        await openHome();
      });
    }

    it("fills the page with the list, also when there are few entries", async () => {
      await startWithExpenses(1);
      await setWindowSize(1000, 760);
      const [list] = await measure('section[aria-label="Recently added"]');
      expect(list?.bottom).toBe(760 - 16);
      await startWithExpenses(12);
    });

    it("can be scrolled to its end in the smallest window, under a header that stays", async () => {
      await setWindowSize(360, 480);
      const [headerBefore] = await measure("header");

      await browser.execute(() => {
        const page = document.querySelector("main");
        page?.scrollTo(0, page.scrollHeight);
      });

      const [header, page, lastRow] = await measure(
        "header",
        "main",
        'section[aria-label="Recently added"] li:last-child',
      );
      expect(header).toEqual(headerBefore);
      expect(lastRow?.bottom).toBeLessThanOrEqual(page?.bottom ?? 0);
      expect(lastRow?.top).toBeGreaterThanOrEqual(page?.top ?? Number.NaN);
      await expect(pocketName()).toBeDisplayed({ withinViewport: true });
    });

    it("leaves Income/Expense in reach in a narrow window", async () => {
      await openIncomeExpense();
      await expect(button("Log")).toBeDisplayed();
      await openHome();
    });

    it("shows a notification below the header, without covering it", async () => {
      await openIncomeExpense();
      await logEntry({ type: "Income", amount: "999999999.99", category: "Investments" });
      await expect(confirmation()).toHaveText(/Successfully logged/);

      const [header, notification] = await measure("header", '[role="status"] > *');

      expect(notification?.top).toBeGreaterThanOrEqual(header?.bottom ?? Number.NaN);
      expect((notification?.top ?? 0) - (header?.bottom ?? 0)).toBeLessThanOrEqual(24);
      const middle = ((notification?.left ?? 0) + (notification?.right ?? 0)) / 2;
      expect(Math.abs(middle - 180)).toBeLessThanOrEqual(1);
      await pocketName().click();
      await expect($("h1")).toHaveText("Home");
    });
  });
});
