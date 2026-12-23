import { $, browser, expect } from "@wdio/globals";
import axe from "axe-core";
import { Key } from "webdriverio";
import { startWithoutEntries } from "./support/app";
import {
  barButton,
  button,
  chooseOption,
  confirmation,
  dialog,
  entryRow,
  entryRows,
  field,
  logEntry,
  openHome,
  openIncomeExpense,
  openNewEntry,
  pointAt,
  pressEscape,
  readFocus,
  setWindowSize,
  tabTo,
  waitUntilBarStops,
} from "./support/screen";

/** Checks what is on screen against every WCAG 2.1 A and AA rule that can be automated. */
async function findAccessibilityProblems() {
  await browser.execute(axe.source);
  return browser.execute(async () => {
    const { axe } = window as unknown as { axe: typeof import("axe-core") };
    // While a dialog is open, nothing behind it can be used
    const context = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document;
    const { violations, passes } = await axe.run(context, {
      runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
    });
    return {
      hasRunChecks: passes.length > 0,
      problems: violations.map(
        ({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html.slice(0, 120)).join(" | ")}`,
      ),
    };
  });
}

const NO_PROBLEMS = { hasRunChecks: true, problems: [] };

/** Lists what Tab reaches from the start of the window, in order. */
async function listTabStops() {
  await browser.execute(() => (document.activeElement as HTMLElement | null)?.blur());
  const names: string[] = [];
  for (let presses = 0; presses < 10; presses += 1) {
    await browser.keys(Key.Tab);
    const { name } = await readFocus();
    if (name === names[0] || name === "nothing") {
      break;
    }
    names.push(name);
  }
  return names;
}

function listHeadings() {
  return browser.execute(() =>
    [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].map(
      ({ localName, textContent }) => `${localName} ${textContent}`,
    ),
  );
}

interface TextLook {
  size: number;
  brightness: number;
}

/** The size and brightness of the first text that each selector finds. */
async function readTextLooks<Name extends string>(selectors: Record<Name, string>) {
  const looks = await browser.execute(
    (queries: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(queries).map(([name, query]) => {
          const element = document.querySelector(query);
          if (!element) {
            throw new Error(`There is no ${query}`);
          }
          const { fontSize, color } = getComputedStyle(element);
          return [
            name,
            {
              size: Number.parseFloat(fontSize),
              brightness: Number(color.match(/\d+/)?.[0]),
            },
          ];
        }),
      ) as Record<string, TextLook>,
    selectors as Record<string, string>,
  );
  return looks as Record<Name, TextLook>;
}

/** Lists everything in the header and the navigation bar that is filled in with solid white. */
function listSolidWhite() {
  return browser.execute(() =>
    [...document.querySelectorAll("header, header *, nav, nav *")]
      .filter((element) => getComputedStyle(element).backgroundColor === "rgb(250, 250, 250)")
      .map((element) => element.textContent),
  );
}

describe("Accessibility", () => {
  describe("both pages with every form of the navigation bar", () => {
    before(async () => {
      await startWithoutEntries();
      await openIncomeExpense();
      await logEntry({ type: "Income", amount: "10", category: "Gifts" });
      await logEntry({ amount: "12.50", category: "Food", note: "Lunch" });
    });

    for (const width of [1000, 360]) {
      it(`meet the WCAG 2.1 AA rules in a window ${width} pixels wide`, async () => {
        // This window is also too short for the home page, so that it has to scroll
        await setWindowSize(width, 480);
        for (const open of [openHome, openIncomeExpense]) {
          await open();
          for (let count = 0; count < 2; count += 1) {
            await waitUntilBarStops();
            await pointAt('header button[aria-label="Navigation bar"]');
            expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
            await barButton().click();
          }
        }
      });
    }

    it("are reached with Tab in the order of the header, the bar, and the page", async () => {
      const header = ["Navigation bar", "Pocket, go to home page"];
      await setWindowSize(1000, 760);
      await openHome();
      expect(await listTabStops()).toEqual([...header, "Income/Expense", "Home"]);

      await openIncomeExpense();
      expect((await listTabStops()).slice(0, 4)).toEqual([
        ...header,
        "Income/Expense",
        "Log entry",
      ]);

      await setWindowSize(360, 640);
      await openHome();
      expect(await listTabStops()).toEqual([...header, "Home"]);

      await barButton().click();
      expect(await listTabStops()).toEqual([...header, "Income/Expense"]);
      await barButton().click();
    });

    it("have headings in the right order", async () => {
      await setWindowSize(1000, 760);
      await openHome();
      expect(await listHeadings()).toEqual(["h1 Home", "h2 Recently added"]);

      await openIncomeExpense();
      expect(await listHeadings()).toEqual(["h1 Income/Expense", "h2 Entries"]);
    });

    it("make the most important text the most prominent", async () => {
      for (const width of [360, 1000]) {
        await setWindowSize(width, 640);
        await openHome();
        const { balance, balanceLabel, heading, category, note, dateTime } = await readTextLooks({
          balance: 'section[aria-label="Total Balance"] p:last-child',
          balanceLabel: 'section[aria-label="Total Balance"] p:first-child',
          heading: "h2",
          category: "li p",
          note: "li p.whitespace-pre-line",
          dateTime: "li time",
        });
        const largestOther = await browser.execute(() =>
          Math.max(
            ...[...document.querySelectorAll("main *")]
              .filter((element) => !element.closest('[aria-label="Total Balance"]'))
              .map((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
          ),
        );

        expect(balance.size).toBeGreaterThan(largestOther);
        for (const mainText of [category, note]) {
          expect(heading.size).toBeGreaterThan(mainText.size);
          expect(dateTime.size).toBeLessThan(mainText.size);
          expect(balanceLabel.brightness).toBeLessThan(mainText.brightness);
        }
      }
    });

    it("fill in only the button of the open page with solid white", async () => {
      await setWindowSize(1000, 760);
      for (const width of [1000, 360]) {
        await setWindowSize(width, 760);
        await openHome();
        for (const [open, expected] of [
          [openHome, []],
          [openIncomeExpense, ["Income/Expense"]],
        ] as const) {
          await open();
          for (let count = 0; count < 2; count += 1) {
            expect(await listSolidWhite()).toEqual([...expected]);
            await barButton().click();
            await waitUntilBarStops();
          }
        }
      }
    });
  });

  describe("WCAG 2.1 AA rules", () => {
    before(async () => {
      await startWithoutEntries();
      await openIncomeExpense();
    });

    it("are met by the empty screen", async () => {
      await $("p*=Nothing here yet").waitForDisplayed();

      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
    });

    it("are met by the form for a new entry and its error messages", async () => {
      await openNewEntry();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);

      await button("Save expense").click();
      await expect(field("Amount")).toBeFocused();

      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
    });

    it("are met by entries and a confirmation", async () => {
      await pressEscape();
      await dialog("New entry").waitForExist({ reverse: true });
      await logEntry({ type: "Income", amount: "10", category: "Gifts" });
      await logEntry({ amount: "12.50", category: "Food", note: "Lunch" });
      await expect(confirmation()).toHaveText(/Expense/);

      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
    });

    it("are met by every dialog", async () => {
      await entryRow(1).$("button=Edit").click();
      await field("Amount").setValue("0");
      await dialog("Edit entry").$("button=Save changes").click();
      await expect(dialog("Edit entry").$('[role="alert"]')).toBeDisplayed();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);

      await pressEscape();
      await expect(dialog("Discard your changes?")).toBeDisplayed();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
      await dialog("Discard your changes?").$("button=Discard changes").click();

      await entryRow(1).$("button=Delete").click();
      await expect(dialog("Delete this entry?")).toBeDisplayed();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
    });
  });

  describe("With the keyboard alone", () => {
    before(async () => {
      await startWithoutEntries();
      await openIncomeExpense();
    });

    it("logs an entry", async () => {
      await button("Log").waitForDisplayed();
      await tabTo("Log entry");
      await browser.keys(Key.Enter);
      await tabTo("Amount");
      await browser.keys("12.50");
      await tabTo("Category");
      // The driver's key presses cannot open or change a list of options
      await chooseOption("Category", "Food");
      await tabTo("Note");
      await browser.keys("Lunch");
      await tabTo("Save expense");
      await browser.keys(Key.Enter);

      await expect(confirmation()).toHaveText(/Successfully logged\s+Expense ₱12\.50/);
      await expect(button("Log")).toBeFocused();
    });

    it("edits it", async () => {
      await tabTo("Edit Expense of ₱12.50");
      await browser.keys(Key.Enter);
      await tabTo("Amount");
      await browser.keys([Key.Ctrl, "a"]);
      await browser.keys("15");
      await browser.keys(Key.Enter);

      await expect(confirmation()).toHaveText(/Successfully updated\s+Expense ₱15\.00/);
      expect((await readFocus()).name).toMatch(/^Edit Expense of ₱15\.00/);
    });

    it("deletes it", async () => {
      await tabTo("Delete Expense of ₱15.00");
      await browser.keys(Key.Enter);
      await expect(dialog("Delete this entry?").$("button=Keep entry")).toBeFocused();
      await tabTo("Delete entry");
      await browser.keys(Key.Enter);

      await expect(confirmation()).toHaveText(/Successfully deleted\s+Expense ₱15\.00/);
      await expect(entryRows()).toBeElementsArrayOfSize(0);
      await expect($('section[aria-label="Entries"]')).toBeFocused();
    });
  });
});
