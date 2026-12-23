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

/** Where elements are in the window, in pixels. */
function measure(...selectors: string[]) {
  return browser.execute(
    (queries: string[]) =>
      queries.map((query) => {
        const element = document.querySelector(query);
        if (!element) {
          throw new Error(`There is no ${query}`);
        }
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      }),
    selectors,
  );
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
      await logEntry({ amount: "2017.50", category: "Housing" });

      await openHome();

      await expect(totalBalance()).toHaveText(/-₱30\.00/);
    });

    it("shortens a long note to 2 lines, which Income/Expense shows in full", async () => {
      await openIncomeExpense();
      await logEntry({
        amount: "1",
        category: "Food",
        note: "A long note about dinner. ".repeat(20).slice(0, 499).padEnd(500, "."),
      });
      expect(await countLines('section[aria-label="Entries"] li p.whitespace-pre-line')).toBeGreaterThan(2);

      await openHome();

      expect(await countLines('section[aria-label="Recently added"] li p.whitespace-pre-line')).toBe(2);
    });
  });

  describe("with 12 entries of ₱1.00", () => {
    before(() => startWithExpenses(12));

    it("opens with the balance of them all and the 10 added last", async () => {
      await expect(totalBalance()).toHaveText(/-₱12\.00/);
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

      await expect(totalBalance()).toHaveText(/-₱17\.00/);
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

      await expect(totalBalance()).toHaveText(/-₱19\.00/);
      await expect(recentRow(2)).toHaveText(/₱3\.00/);
    });

    it("no longer shows a deleted entry", async () => {
      await openIncomeExpense();
      await entryRow(1).$("button=Delete").click();
      await dialog("Delete this entry?").$("button=Delete entry").click();
      await dialog("Delete this entry?").waitForExist({ reverse: true });

      await openHome();

      await expect(totalBalance()).toHaveText(/-₱16\.00/);
      await expect(recentRows()).toBeElementsArrayOfSize(10);
      await expect(recentRow(2)).toHaveText(
        expect.stringContaining(formatDateTime("2026-11-01T00:10")),
      );
    });

    it("shows the same after a restart", async () => {
      const readRows = () => recentRows().map((row) => row.getText());
      const before = await readRows();

      await restartApp();

      await expect(totalBalance()).toHaveText(/-₱16\.00/);
      expect(await readRows()).toEqual(before);
    });
  });

  describe("at every window size", () => {
    before(() => startWithExpenses(12));

    it("has the navigation bar on the left in a wide window", async () => {
      await setWindowSize(1000, 760);
      const [bar, page] = await measure("nav", "main");

      expect(bar?.left).toBe(0);
      expect(page?.left).toBeGreaterThanOrEqual(bar?.right ?? Number.NaN);
      expect(page?.top).toBe(bar?.top);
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
      await logEntry({ amount: "999999999.99", category: "Entertainment" });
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
