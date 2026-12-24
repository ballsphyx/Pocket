import { $, browser, expect } from "@wdio/globals";
import axe from "axe-core";
import { Key } from "webdriverio";
import {
  startWithAccounts,
  startWithMoney,
  startWithoutAccounts,
  startWithoutEntries,
} from "./support/app";
import {
  accountCard,
  accountRow,
  accountRows,
  barButton,
  button,
  chooseOption,
  chooseType,
  confirmation,
  dialog,
  editAccount,
  entryRow,
  entryRows,
  field,
  logEntry,
  logTransfer,
  openAccounts,
  openEditAccount,
  openHome,
  openIncomeExpense,
  openNewAccount,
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
  describe("the pages with every form of the navigation bar", () => {
    before(async () => {
      await startWithoutEntries();
      await openIncomeExpense();
      await logEntry({ type: "Income", amount: "20", category: "Gifts" });
      await logEntry({ amount: "12.50", category: "Food", note: "Lunch" });
    });

    for (const width of [1000, 360]) {
      it(`meet the WCAG 2.1 AA rules in a window ${width} pixels wide`, async () => {
        // This window is also too short for the home page, so that it has to scroll
        await setWindowSize(width, 480);
        for (const open of [openHome, openIncomeExpense, openAccounts]) {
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
      const header = ["Pocket, go to home page", "Navigation bar"];
      await setWindowSize(1000, 760);
      await openHome();
      expect(await listTabStops()).toEqual([
        ...header,
        "Home",
        "Income/Expense",
        "Accounts",
        "Home",
        "Wallet, Cash, ₱7.50, go to account",
      ]);

      await openIncomeExpense();
      expect((await listTabStops()).slice(0, 6)).toEqual([
        ...header,
        "Home",
        "Income/Expense",
        "Accounts",
        "Log entry",
      ]);

      await openAccounts();
      expect(await listTabStops()).toEqual([
        ...header,
        "Home",
        "Income/Expense",
        "Accounts",
        "Add account",
        "Edit Wallet, Cash",
        "Delete Wallet, Cash",
      ]);

      await setWindowSize(360, 640);
      await openHome();
      expect(await listTabStops()).toEqual([
        ...header,
        "Home",
        "Wallet, Cash, ₱7.50, go to account",
      ]);

      await barButton().click();
      expect(await listTabStops()).toEqual([...header, "Home", "Income/Expense", "Accounts"]);
      await barButton().click();
    });

    it("have headings in the right order", async () => {
      await setWindowSize(1000, 760);
      await openHome();
      expect(await listHeadings()).toEqual(["h1 Home", "h2 Recently added"]);

      await openIncomeExpense();
      expect(await listHeadings()).toEqual(["h1 Income/Expense", "h2 Entries"]);

      await openAccounts();
      expect(await listHeadings()).toEqual(["h1 Accounts", "h2 Accounts"]);
    });

    it("make the most important text the most prominent", async () => {
      for (const width of [360, 1000]) {
        await setWindowSize(width, 640);
        await openHome();
        const { balance, balanceLabel, heading, category, note, dateTime } = await readTextLooks({
          balance: 'section[aria-label="Total Balance"] > :last-child',
          balanceLabel: 'section[aria-label="Total Balance"] > :first-child',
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
          [openHome, ["Home"]],
          [openIncomeExpense, ["Income/Expense"]],
          [openAccounts, ["Accounts"]],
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
      await logEntry({ type: "Income", amount: "20", category: "Gifts" });
      await logEntry({ amount: "12.50", category: "Food", note: "Lunch" });
      await expect(confirmation()).toHaveText(/Expense/);

      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
    });

    it("are met by the pages without accounts", async () => {
      await startWithoutAccounts();
      for (const width of [1000, 360]) {
        await setWindowSize(width, 480);
        for (const open of [openHome, openIncomeExpense, openAccounts]) {
          await open();
          await waitUntilBarStops();
          expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
        }
      }
      await setWindowSize(1000, 760);
      await openHome();
      expect(await listTabStops()).toEqual([
        "Pocket, go to home page",
        "Navigation bar",
        "Home",
        "Income/Expense",
        "Accounts",
        "Home",
        "Go to Accounts",
      ]);
    });

    it("are met by every form and dialog for accounts and transfers", async () => {
      const expectNoProblems = async (title: string) => {
        await expect(dialog(title)).toBeDisplayed();
        expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
      };
      await startWithAccounts([
        { name: "Wallet", type: "cash", startCentavos: 100_000 },
        { name: "GCash", type: "eWallet" },
        { name: "BPI", type: "bank" },
        { name: "Maya", type: "eWallet" },
        { name: "Unused", type: "bank" },
      ]);
      await setWindowSize(1000, 760);
      await openIncomeExpense();
      await logTransfer({ amount: "10", from: "Wallet", to: "GCash" });
      await openHome();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
      await openIncomeExpense();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);

      await openNewEntry();
      await chooseType("Transfer");
      await button("Save transfer").click();
      await expect(field("Amount")).toBeFocused();
      await expectNoProblems("New entry");
      await pressEscape();
      await dialog("Discard your changes?").$("button=Discard changes").click();
      await entryRow(1).$("button=Edit").click();
      await expectNoProblems("Edit transfer");
      await pressEscape();
      await entryRow(1).$("button=Delete").click();
      await expectNoProblems("Delete this transfer?");
      await pressEscape();

      await openAccounts();
      await openNewAccount();
      await expectNoProblems("New account");
      await button("Save account").click();
      await expect(field("Name")).toBeFocused();
      await expectNoProblems("New account");
      await pressEscape();
      await accountRow(1).$("button=Edit").click();
      await expectNoProblems("Edit account");
      await pressEscape();
      await accountRow(1).$("button=Delete").click();
      await expectNoProblems("This account cannot be deleted.");
      await pressEscape();
      await accountRow(5).$("button=Delete").click();
      await expectNoProblems("Delete this account?");
      await pressEscape();
      await dialog("Delete this account?").waitForExist({ reverse: true });
    });

    it("are met by cards, an account with focus, and everything about balance adjustments", async () => {
      await openHome();
      await pointAt('main ul[aria-label="Accounts"] button');
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
      await accountCard(2).$("button").click();
      await expect(accountRow(2)).toBeFocused();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);

      await openEditAccount(2);
      await field("Balance").setValue("-50");
      await button("Save changes").click();
      await expect($("p=The balance cannot be negative. Enter ₱0.00 or more.")).toBeDisplayed();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
      await pressEscape();
      await button("Discard changes").click();
      await dialog("Edit account").waitForExist({ reverse: true });

      await editAccount(2, { balance: "5" });
      for (const open of [openHome, openIncomeExpense]) {
        await open();
        await expect($("main")).toHaveText(/Balance adjustment/);
        expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
      }
      await entryRow(1).$("button=Delete").click();
      await expect(dialog("Delete this balance adjustment?")).toBeDisplayed();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
    });

    it("are met when only one account exists, so that Transfer cannot be chosen", async () => {
      await startWithoutEntries();
      await openIncomeExpense();
      await openNewEntry();
      // It is also empty, which the form says at once
      await expect($("p*=This account is empty.")).toBeDisplayed();

      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
      await pressEscape();
      await dialog("New entry").waitForExist({ reverse: true });
      await logEntry({ type: "Income", amount: "20", category: "Gifts" });
      await logEntry({ amount: "12.50", category: "Food", note: "Lunch" });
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
      await startWithMoney();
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
      await expect(entryRows()).toBeElementsArrayOfSize(1);
      await expect($('section[aria-label="Entries"]')).toBeFocused();
    });
  });

  describe("Accounts and transfers with the keyboard alone", () => {
    before(startWithoutAccounts);

    async function press(name: string) {
      await tabTo(name);
      await browser.keys(Key.Enter);
    }

    /**
     * Does what Space or an arrow key does in a group of choices, because the driver's own do nothing there.
     * A press with the pointer would hide the focus.
     */
    async function chooseWithKeyboard(choice: string) {
      await browser.execute((label: string) => {
        const input = [...document.querySelectorAll<HTMLInputElement>("dialog[open] input[type=radio]")].find(
          ({ labels }) => labels?.[0]?.textContent === label,
        );
        input?.focus();
        input?.click();
      }, choice);
      expect(await readFocus()).toEqual({ name: choice, isVisible: true });
    }

    it("adds an account, and refuses its name for another", async () => {
      await press("Accounts");
      await press("Add account");
      expect((await readFocus()).name).toBe("Name (required)");
      await browser.keys("Wallet");
      await tabTo("Cash");
      await chooseWithKeyboard("Cash");
      await press("Save account");
      await expect(confirmation()).toHaveText(/Successfully added\s*Wallet/);
      await expect(button("Add account")).toBeFocused();

      await browser.keys(Key.Enter);
      await browser.keys(" wallet ");
      await tabTo("Cash");
      await chooseWithKeyboard("Cash");
      await press("Save account");
      await expect($("p*=You already have an account named Wallet.")).toBeDisplayed();
      await expect(field("Name")).toBeFocused();

      await browser.keys([Key.Ctrl, "a"]);
      await browser.keys("GCash");
      await tabTo("Cash");
      await chooseWithKeyboard("E-wallet");
      await press("Save account");
      await expect(accountRows()).toBeElementsArrayOfSize(2);
      await expect(accountRow(2)).toHaveText(/GCash.*E-wallet/s);
    });

    it("switches to a transfer, is told about the same account twice, and logs it", async () => {
      await press("Income/Expense");
      await logEntry({ type: "Income", amount: "1000", category: "Salary", account: "Wallet" });
      await press("Log entry");
      await tabTo("Amount");
      await browser.keys("500");
      // The driver's key presses cannot open or change a list of options
      await tabTo("Account");
      await chooseOption("Account", "Wallet");
      await tabTo("Expense");
      await chooseWithKeyboard("Transfer");
      await tabTo("From");
      await expect(field("From")).toHaveValue("1");
      await tabTo("To");
      await chooseOption("To", "Wallet");
      await press("Save transfer");
      await expect($("p*=Choose a different account")).toBeDisplayed();
      await expect(field("To")).toBeFocused();

      await chooseOption("To", "GCash");
      await press("Save transfer");
      await expect(confirmation()).toHaveText(/Successfully logged.*Transfer ₱500\.00/s);
      await expect(entryRow(1)).toHaveText(/Wallet → GCash/);
    });

    it("explains why an account in use cannot be deleted", async () => {
      await press("Accounts");
      await press("Delete GCash, E-wallet");
      await expect(dialog("This account cannot be deleted.").$("button=Close")).toBeFocused();
      await browser.keys(Key.Enter);

      await dialog("This account cannot be deleted.").waitForExist({ reverse: true });
      expect((await readFocus()).name).toBe("Delete GCash, E-wallet");
    });

    it("changes a balance, goes to its account from the home page, and undoes the change", async () => {
      await press("Edit GCash, E-wallet");
      await tabTo("Balance");
      await browser.keys([Key.Ctrl, "a"]);
      await browser.keys("350");
      await browser.keys(Key.Enter);
      await expect(confirmation()).toHaveText(/Successfully updated\s*GCash\s*₱350\.00/);
      expect((await readFocus()).name).toBe("Edit GCash, E-wallet");

      await press("Home");
      await press("GCash, E-wallet, ₱350.00, go to account");
      expect(await readFocus()).toEqual({ name: "GCash, E-wallet, ₱350.00", isVisible: true });
      await browser.keys(Key.Tab);
      expect((await readFocus()).name).toBe("Edit GCash, E-wallet");
      await browser.keys(Key.Enter);
      await dialog("Edit account").waitForDisplayed();
      await press("Cancel");
      await dialog("Edit account").waitForExist({ reverse: true });

      await press("Income/Expense");
      await press("Delete Balance adjustment of -₱150.00");
      await expect(button("Keep balance adjustment")).toBeFocused();
      await press("Delete balance adjustment");
      await expect(confirmation()).toHaveText(
        /Successfully deleted\s*Balance adjustment\s*-₱150\.00\s*GCash/,
      );
      await press("Accounts");
      await expect(accountRow(2)).toHaveText(/GCash.*₱500\.00/s);
    });
  });
});
