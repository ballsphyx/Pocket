import { $, browser, expect } from "@wdio/globals";
import { formatDateTime } from "../../src/format/date-time";
import {
  changeDatabase,
  restartApp,
  startWithBudgets,
  startWithExpenses,
  startWithoutEntries,
} from "./support/app";
import {
  addLoan,
  barButton,
  budgetOverview,
  button,
  confirmation,
  dayFromToday,
  dialog,
  entryRow,
  field,
  loanRow,
  logEntry,
  measure,
  openHome,
  openIncomeExpense,
  openLoans,
  pocketName,
  recentRow,
  recentRows,
  setWindowSize,
  tabTo,
  totalBalance,
  waitUntilBarStops,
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
      await button("Go to Income/Expense").click();
      await expect($("h1")).toHaveText("Income/Expense");
      await openHome();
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
      await expect($('section[aria-label="Recently added"] li button')).not.toBeExisting();
    });

    it("leads to all entries", async () => {
      await $('section[aria-label="Recently added"]').$("button=See all").click();

      await expect($("h1")).toHaveText("Income/Expense");
      await openHome();
    });

    it("shows a negative balance", async () => {
      await openIncomeExpense();
      await logEntry({ amount: "1987.50", category: "Housing", date: "2026-02-01", time: "08:00" });
      // The income was less than what is already spent
      await entryRow(1).$('button[aria-label^="Edit "]').click();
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
      await entryRow(1).$('button[aria-label^="Edit "]').click();
      await field("Amount").setValue("3");
      await dialog("Edit entry").$("button=Save changes").click();
      await dialog("Edit entry").waitForExist({ reverse: true });

      await openHome();

      await expect(totalBalance()).toHaveText(/₱81\.00/);
      await expect(recentRow(2)).toHaveText(/₱3\.00/);
    });

    it("no longer shows a deleted entry", async () => {
      await openIncomeExpense();
      await entryRow(1).$('button[aria-label^="Delete "]').click();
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

  describe("with budgets", () => {
    const LONG_NAME = "Pinakanakakapagpabagabag".repeat(3).slice(0, 50);

    before(async () => {
      const shared = { expectedIncomeCentavos: 99_999_999_999, planned: { food: 99_999_999_999 } };
      await startWithBudgets([
        { ...shared, name: "Ends later", startDate: dayFromToday(0), endDate: dayFromToday(2) },
        { ...shared, name: "Starts first", startDate: dayFromToday(-2), endDate: dayFromToday(1) },
        { ...shared, name: LONG_NAME, startDate: dayFromToday(-1), endDate: dayFromToday(1) },
        { ...shared, name: "Next", startDate: dayFromToday(1), endDate: dayFromToday(1) },
      ]);
      await setWindowSize(1000, 760);
      await openIncomeExpense();
      await logEntry({ type: "Income", amount: "999999999.99", category: "Investments" });
      await logEntry({ amount: "999999999.99", category: "Entertainment", note: "Lights" });
      await openHome();
    });

    it("shows the one that ends first, and with the same end, the one that starts last", async () => {
      await expect(budgetOverview().$("h3")).toHaveText(LONG_NAME);
      await expect(budgetOverview()).toHaveText(/2 days left/);
      expect(await countLines('section[aria-label="Budget"] h3')).toBe(1);
    });

    it("gives it and the loans below it 70% of the width and the entries 30%, equally high, with every form of the bar", async () => {
      for (const form of ["full", "strip"]) {
        await waitUntilBarStops();
        const [budget, loans, list] = await measure(
          'section[aria-label="Budget"]',
          'section[aria-label="Loans"]',
          'section[aria-label="Recently added"]',
        );
        if (!budget || !loans || !list) {
          throw new Error("There is nothing to compare");
        }
        const [budgetWidth, listWidth] = [budget.right - budget.left, list.right - list.left];
        const share = (100 * budgetWidth) / (budgetWidth + listWidth);

        expect({ form, isClose: Math.abs(share - 70) <= 1 }).toEqual({ form, isClose: true });
        expect(list.left - budget.right).toBe(16);
        expect(loans).toMatchObject({ left: budget.left, right: budget.right });
        expect(loans.top - budget.bottom).toBe(16);
        expect(list.top).toBe(budget.top);
        // Their shares of the height are not whole numbers of pixels
        expect(Math.round(loans.bottom)).toBe(list.bottom);
        await barButton().click();
      }
      await waitUntilBarStops();
    });

    it("shows whole names and amounts in the narrow column", async () => {
      await expect(recentRow(1)).toHaveText(
        /Entertainment\s*Expense ₱999,999,999\.99\s*Lights\s*Wallet · /,
      );
      const cutOff = await browser.execute(() =>
        [...document.querySelectorAll('section[aria-label="Recently added"] *')]
          .filter(({ scrollWidth, clientWidth }) => clientWidth > 0 && scrollWidth > clientWidth)
          .filter((element) => !element.classList.contains("sr-only"))
          .map(({ textContent }) => textContent),
      );
      expect(cutOff).toEqual([]);
    });

    it("has equally high headings, with each button on one line, also in the narrow column", async () => {
      await setWindowSize(1000, 760);
      await waitUntilBarStops();
      const HEADINGS = ["Budget", "Recently added"].map(
        (name) => `section[aria-label="${name}"] > :first-child`,
      );
      const [budget, list] = await measure(...HEADINGS);
      const [budgetButton, listButton] = await measure(
        ...HEADINGS.map((heading) => `${heading} button`),
      );
      const findHeight = (box: typeof budget) => (box?.bottom ?? 0) - (box?.top ?? 0);

      expect(list?.bottom).toBe(budget?.bottom);
      expect(findHeight(listButton)).toBe(findHeight(budgetButton));
    });

    it("has them below each other from a page area just under 720 pixels", async () => {
      // The full bar has 224 pixels, and the page has 16 at each side
      for (const [pageArea, isBeside] of [
        [720, true],
        [719, false],
      ] as const) {
        await setWindowSize(pageArea + 224 + 32, 760);
        await waitUntilBarStops();
        const [budget, loans, list] = await measure(
          'section[aria-label="Budget"]',
          'section[aria-label="Loans"]',
          'section[aria-label="Recently added"]',
        );

        expect({ pageArea, isBeside: budget?.top === list?.top }).toEqual({ pageArea, isBeside });
        if (!isBeside) {
          expect(list).toMatchObject({ left: budget?.left, right: budget?.right });
          expect((list?.top ?? 0) - (loans?.bottom ?? 0)).toBe(16);
        }
      }
    });

    it("has the largest text in the Total Balance, and what remains is the largest in the budget", async () => {
      for (const width of [360, 1000]) {
        await setWindowSize(width, 760);
        const { total, remaining, others } = await browser.execute(() => {
          const readSize = (element: Element) =>
            Number.parseFloat(getComputedStyle(element).fontSize);
          const texts = [...document.querySelectorAll('section[aria-label="Budget"] *')];
          const amount = texts.find(({ textContent }) => /^(₱|Over by )[\d,.₱]+$/.test(textContent));
          const balance = document.querySelector('section[aria-label="Total Balance"] > :last-child');
          if (!amount || !balance) {
            throw new Error("An amount is missing");
          }
          return {
            total: readSize(balance),
            remaining: readSize(amount),
            others: Math.max(...texts.filter((text) => text !== amount).map(readSize)),
          };
        });

        expect(total).toBeGreaterThan(remaining);
        expect(remaining).toBeGreaterThan(others);
      }
    });

    it("keeps the size of each part, which scrolls instead of the page, however much is in it", async () => {
      const LOANS = 'section[aria-label="Loans"]';
      const PARTS = ['section[aria-label="Budget"]', LOANS, 'section[aria-label="Recently added"]'];
      const readHowFarItScrolls = (selector: string) =>
        browser.execute((query: string) => {
          const element = document.querySelector(query);
          return element ? element.scrollHeight - element.clientHeight : Number.NaN;
        }, selector);
      await setWindowSize(1000, 760);
      await waitUntilBarStops();
      const before = await measure(...PARTS);
      await openIncomeExpense();
      for (let count = 0; count < 8; count += 1) {
        await logEntry({ type: "Income", amount: "1", category: "Gifts" });
      }
      await openLoans();
      for (const name of ["Phone", "Laptop", "Fridge", "Bike"]) {
        await addLoan({
          kind: "installment",
          name,
          bill: "10",
          totalPayments: "2",
          nextDueDate: "2099-01-15",
        });
      }
      await openHome();

      expect(await measure(...PARTS)).toEqual(before);
      expect(await readHowFarItScrolls("main")).toBe(0);
      expect(before.at(-1)?.bottom).toBe(760 - 16);
      for (const part of PARTS) {
        expect(await readHowFarItScrolls(`${part} > :last-child`)).toBeGreaterThan(0);
      }

      await tabTo("Loans, scrollable");
      // The driver's key presses cannot scroll
      await browser.execute(() => document.activeElement?.scrollTo(0, 10_000));
      const [panel, lastRow] = await measure(LOANS, `${LOANS} li:last-child`);
      expect(lastRow?.bottom).toBeLessThanOrEqual(panel?.bottom ?? 0);
      await expect(loanRow("Phone")).toBeDisplayed();
    });

    it("leads to all budgets, and says when there is none for today", async () => {
      await setWindowSize(1000, 760);
      await budgetOverview().$("button").click();
      await expect($("h1")).toHaveText("Budget");

      changeDatabase("DELETE FROM budgets WHERE name <> 'Next'");
      await restartApp();
      await expect(budgetOverview()).toHaveText(/You have no budget for today\./);
      await button("Go to Budget").click();

      await expect($("h1")).toHaveText("Budget");
      await openHome();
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
        const [bar, page, balance, cards, budget, list] = await measure(
          "nav",
          "main",
          'section[aria-label="Total Balance"]',
          'main ul[aria-label="Accounts"]',
          'section[aria-label="Budget"]',
          'section[aria-label="Recently added"]',
        );

        expect(bar).toMatchObject({ left: 0, top: 0, bottom: height });
        expect(page).toMatchObject({ left: bar?.right, right: width, top: 0, bottom: height });
        // Only the page's own margin is around its panels
        const left = (bar?.right ?? 0) + 16;
        expect(balance).toMatchObject({ left, top: 16 });
        expect(cards).toMatchObject({ right: width - 16, top: 16 });
        expect(budget).toMatchObject({ left });
        // Its share of the width is not a whole number of pixels
        expect(Math.round(list?.right ?? Number.NaN)).toBe(width - 16);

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
        for (const query of ["main", 'section[aria-label="Recently added"] > :last-child']) {
          const area = document.querySelector(query);
          area?.scrollTo(0, area.scrollHeight);
        }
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

      const [header, notification] = await measure("header", ':has(> [role="status"])');

      expect(notification?.top).toBeGreaterThanOrEqual(header?.bottom ?? Number.NaN);
      expect((notification?.top ?? 0) - (header?.bottom ?? 0)).toBeLessThanOrEqual(24);
      const middle = ((notification?.left ?? 0) + (notification?.right ?? 0)) / 2;
      expect(Math.abs(middle - 180)).toBeLessThanOrEqual(1);
      await pocketName().click();
      await expect($("h1")).toHaveText("Home");
    });
  });
});
