import { $, browser, expect } from "@wdio/globals";
import axe from "axe-core";
import { Key } from "webdriverio";
import {
  refuseSavingLook,
  startWithAccounts,
  startWithBudgets,
  startWithMoney,
  startWithoutAccounts,
  startWithoutEntries,
} from "./support/app";
import {
  accountCard,
  accountRow,
  accountRows,
  addLoan,
  barButton,
  budgetOverview,
  budgetRow,
  button,
  chooseLook,
  chooseOption,
  chooseType,
  confirmation,
  dayFromToday,
  dialog,
  editAccount,
  entryRow,
  entryRows,
  field,
  fillInBudget,
  fillInLoan,
  historyRows,
  listBudgets,
  loanDetails,
  loanRow,
  loansPanel,
  LOOKS,
  type Look,
  logEntry,
  logTransfer,
  modeToggle,
  openAccounts,
  openBudgets,
  openEditAccount,
  openHome,
  openIncomeExpense,
  openLoanButton,
  openLoans,
  openNewAccount,
  openNewBudget,
  openNewEntry,
  openNewLoan,
  payLoan,
  pointAt,
  pressEscape,
  readFocus,
  sakuraToggle,
  setWindowSize,
  showLook,
  tabTo,
  waitUntilBarStops,
} from "./support/screen";

/** Checks what is on screen against every WCAG 2.1 A and AA rule that can be automated, in all four looks. */
async function findAccessibilityProblems() {
  await browser.execute(axe.source);
  return browser.execute(async () => {
    const { axe } = window as unknown as { axe: typeof import("axe-core") };
    // While a dialog is open, nothing behind it can be used
    const context = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document;
    const { dataset } = document.documentElement;
    const { mode: chosenMode, theme: chosenTheme } = dataset;
    const problems: string[] = [];
    let hasRunChecks = true;
    for (const look of ["dark standard", "dark sakura", "light standard", "light sakura"]) {
      [dataset.mode, dataset.theme] = look.split(" ");
      const { violations, passes } = await axe.run(context, {
        runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      });
      hasRunChecks &&= passes.length > 0;
      for (const { id, nodes } of violations) {
        problems.push(`${look}, ${id}: ${nodes.map(({ html }) => html.slice(0, 120)).join(" | ")}`);
      }
    }
    dataset.mode = chosenMode;
    dataset.theme = chosenTheme;
    return { hasRunChecks, problems };
  });
}

const NO_PROBLEMS = { hasRunChecks: true, problems: [] };

/** Lists what Tab reaches from the start of the window, in order. */
async function listTabStops() {
  await browser.execute(() => (document.activeElement as HTMLElement | null)?.blur());
  const names: string[] = [];
  for (let presses = 0; presses < 20; presses += 1) {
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

/** The color that fills in what is selected. */
const SOLID = {
  dark: { standard: "rgb(250, 250, 250)", sakura: "rgb(255, 138, 200)" },
  light: { standard: "rgb(23, 23, 23)", sakura: "rgb(179, 18, 125)" },
};

/** Lists everything in the header and the navigation bar that is filled in with the solid color of a look. */
function listSolid({ mode, theme }: Look) {
  return browser.execute(
    (color: string) =>
      [...document.querySelectorAll("header, header *, nav, nav *")]
        .filter((element) => getComputedStyle(element).backgroundColor === color)
        .map((element) => element.textContent),
    SOLID[mode][theme],
  );
}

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
        for (const open of [openHome, openIncomeExpense, openAccounts, openBudgets, openLoans]) {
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
        "Budget",
        "Loans",
        "Dark Mode",
        "Sakura Mode",
        "Home",
        "Wallet, Cash, ₱7.50, go to account",
        "Go to Budget",
        "Go to Loans",
        "See all entries",
      ]);

      await openIncomeExpense();
      expect((await listTabStops()).slice(0, 10)).toEqual([
        ...header,
        "Home",
        "Income/Expense",
        "Accounts",
        "Budget",
        "Loans",
        "Dark Mode",
        "Sakura Mode",
        "Log entry",
      ]);

      await openAccounts();
      expect(await listTabStops()).toEqual([
        ...header,
        "Home",
        "Income/Expense",
        "Accounts",
        "Budget",
        "Loans",
        "Dark Mode",
        "Sakura Mode",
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
        "Go to Budget",
        "Go to Loans",
        "See all entries",
      ]);

      await barButton().click();
      expect(await listTabStops()).toEqual([
        ...header,
        "Home",
        "Income/Expense",
        "Accounts",
        "Budget",
        "Loans",
        "Dark Mode",
        "Sakura Mode",
      ]);
      await barButton().click();
    });

    it("have headings in the right order", async () => {
      await setWindowSize(1000, 760);
      await openHome();
      expect(await listHeadings()).toEqual([
        "h1 Home",
        "h2 Budget",
        "h2 Loans",
        "h2 Recently added",
      ]);

      await openIncomeExpense();
      expect(await listHeadings()).toEqual(["h1 Income/Expense", "h2 Entries"]);

      await openAccounts();
      expect(await listHeadings()).toEqual(["h1 Accounts", "h2 Accounts"]);
    });

    it("make the most important text the most prominent", async () => {
      for (const [width, look] of [360, 1000].flatMap((width) => LOOKS.map((look) => [width, look] as const))) {
        await setWindowSize(width, 640);
        await openHome();
        await showLook(look);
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
          // Closer to the background, which is dark or light
          const [duller, clearer] = [balanceLabel.brightness, mainText.brightness];
          expect(look.mode === "dark" ? clearer - duller : duller - clearer).toBeGreaterThan(20);
        }
      }
      await showLook({ mode: "dark", theme: "standard" });
    });

    it("fill in only the button of the open page, and the tracks of toggles that are not off", async () => {
      for (const look of LOOKS) {
        await setWindowSize(1000, 760);
        await chooseLook(look);
        // Each mode and each theme in both window sizes, but not each look, because this takes long
        const width = (look.mode === "dark") === (look.theme === "standard") ? 1000 : 360;
        await setWindowSize(width, 760);
        await openHome();
        for (const [open, expected] of [
          [openHome, ["Home"]],
          [openIncomeExpense, ["Income/Expense"]],
          [openAccounts, ["Accounts"]],
          [openBudgets, ["Budget"]],
        ] as const) {
          await open();
          for (let count = 0; count < 2; count += 1) {
            // The strip has no room for the switch, which has no text of its own
            const hasSwitch = width < 768 || (await barButton().getAttribute("aria-expanded")) === "true";
            const tracks = look.theme === "sakura" ? ["", ""] : [""];
            expect(await listSolid(look)).toEqual([...expected, ...(hasSwitch ? tracks : [])]);
            await barButton().click();
            await waitUntilBarStops();
          }
        }
      }
    });
  });

  describe("the message about a look that cannot be saved", () => {
    before(async () => {
      await startWithoutEntries();
      await setWindowSize(1000, 760);
      refuseSavingLook();
      await modeToggle().click();
      await sakuraToggle().click();
      await expect($('nav [role="alert"]')).toBeDisplayed();
    });

    for (const width of [1000, 360]) {
      it(`meets the WCAG 2.1 AA rules in every form of the bar in a window ${width} pixels wide`, async () => {
        await setWindowSize(width, 480);
        for (let count = 0; count < 2; count += 1) {
          await waitUntilBarStops();
          expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
          await barButton().click();
        }
      });
    }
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
        for (const open of [openHome, openIncomeExpense, openAccounts, openBudgets, openLoans]) {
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
        "Budget",
        "Loans",
        "Dark Mode",
        "Sakura Mode",
        "Home",
        "Go to Accounts",
        "Go to Budget",
        "Go to Loans",
        "Go to Income/Expense",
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
      await entryRow(1).$('button[aria-label^="Edit "]').click();
      await expectNoProblems("Edit transfer");
      await pressEscape();
      await entryRow(1).$('button[aria-label^="Delete "]').click();
      await expectNoProblems("Delete this transfer?");
      await pressEscape();

      await openAccounts();
      await openNewAccount();
      await expectNoProblems("New account");
      await button("Save account").click();
      await expect(field("Name")).toBeFocused();
      await expectNoProblems("New account");
      await pressEscape();
      await accountRow(1).$('button[aria-label^="Edit "]').click();
      await expectNoProblems("Edit account");
      await pressEscape();
      await accountRow(1).$('button[aria-label^="Delete "]').click();
      await expectNoProblems("This account cannot be deleted.");
      await pressEscape();
      await accountRow(5).$('button[aria-label^="Delete "]').click();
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
      await entryRow(1).$('button[aria-label^="Delete "]').click();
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
      await entryRow(1).$('button[aria-label^="Edit "]').click();
      await field("Amount").setValue("0");
      await dialog("Edit entry").$("button=Save changes").click();
      await expect(dialog("Edit entry").$('[role="alert"]')).toBeDisplayed();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);

      await pressEscape();
      await expect(dialog("Discard your changes?")).toBeDisplayed();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
      await dialog("Discard your changes?").$("button=Discard changes").click();

      await entryRow(1).$('button[aria-label^="Delete "]').click();
      await expect(dialog("Delete this entry?")).toBeDisplayed();
      expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
    });
  });

  describe("budgets", () => {
    before(async () => {
      await startWithBudgets([
        {
          name: "Over",
          startDate: dayFromToday(-1),
          endDate: dayFromToday(0),
          expectedIncomeCentavos: 10_000,
          planned: { food: 5_000, transport: 5_000 },
        },
        {
          name: "Later",
          startDate: dayFromToday(1),
          endDate: dayFromToday(9),
          expectedIncomeCentavos: 10_000,
          planned: { food: 5_000 },
        },
      ]);
      await openIncomeExpense();
      await logEntry({ amount: "200", category: "Food" });
    });

    for (const width of [1000, 360]) {
      it(`meet the WCAG 2.1 AA rules in a window ${width} pixels wide`, async () => {
        const expectNoProblems = async (title?: string) => {
          if (title !== undefined) {
            await expect(dialog(title)).toBeDisplayed();
          }
          expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
        };
        await setWindowSize(width, 760);
        await openHome();
        await expect(budgetOverview()).toHaveText(/Over by ₱100\.00/);
        await expectNoProblems();
        await openBudgets();
        await expectNoProblems();

        await openNewBudget();
        await expectNoProblems("New budget");
        await button("Add category").click();
        await fillInBudget({ endDate: "2020-01-01" });
        await button("Save budget").click();
        await expect(field("Name")).toBeFocused();
        await expectNoProblems("New budget");
        await pressEscape();
        await dialog("Discard your changes?").$("button=Discard changes").click();
        await dialog("New budget").waitForExist({ reverse: true });

        for (const [action, title] of [
          ["Edit", "Edit budget"],
          ["Copy", "New budget"],
          ["Delete", "Delete this budget?"],
        ] as const) {
          await budgetRow("Over").$(`button[aria-label^="${action} "]`).click();
          await expectNoProblems(title);
          await pressEscape();
          await dialog(title).waitForExist({ reverse: true });
        }
      });
    }

    it("have headings in the right order", async () => {
      await openHome();
      expect(await listHeadings()).toEqual([
        "h1 Home",
        "h2 Budget",
        "h3 Over",
        "h2 Loans",
        "h2 Recently added",
      ]);
      await openBudgets();
      expect(await listHeadings()).toEqual(["h1 Budget", "h2 Budgets", "h3 Over", "h3 Later"]);
    });
  });

  describe("loans", () => {
    const today = dayFromToday(0);

    before(async () => {
      await startWithAccounts([
        { name: "GCash", type: "eWallet", startCentavos: 1_000_000 },
        { name: "BPI", type: "bank", startCentavos: 1_000_000 },
      ]);
      await openBudgets();
      await openNewBudget();
      await fillInBudget({
        name: "Today",
        startDate: today,
        endDate: today,
        expectedIncome: "100",
        planned: [{ category: "Food", amount: "50" }],
      });
      await button("Save budget").click();
      await dialog("New budget").waitForExist({ reverse: true });
      await openLoans();
      await addLoan({
        kind: "installment",
        name: "Home Credit",
        bill: "1500",
        totalPayments: "12",
        alreadyMade: "2",
        nextDueDate: dayFromToday(-31),
      });
      await payLoan("Home Credit", { account: "BPI" });
      await addLoan({ kind: "installment", name: "Phone", bill: "9", totalPayments: "2", nextDueDate: today });
      await addLoan({ kind: "lent", amount: "500", name: "Ben", account: "GCash" });
    });

    for (const width of [1000, 360]) {
      it(`meet the WCAG 2.1 AA rules in a window ${width} pixels wide`, async () => {
        const expectNoProblems = async (title?: string) => {
          if (title !== undefined) {
            await expect(dialog(title)).toBeDisplayed();
          }
          expect(await findAccessibilityProblems()).toEqual(NO_PROBLEMS);
        };
        const close = async (title: string) => {
          await pressEscape();
          await dialog(title).waitForExist({ reverse: true });
        };
        const discard = async (title: string) => {
          await pressEscape();
          await dialog("Discard your changes?").$("button=Discard changes").click();
          await dialog(title).waitForExist({ reverse: true });
        };
        await setWindowSize(width, 760);
        await openLoans();
        await expectNoProblems();

        await openNewLoan();
        await expectNoProblems("New loan");
        await button("Save loan").click();
        await expect(field("Store or lender")).toBeFocused();
        await expectNoProblems("New loan");
        await fillInLoan({ kind: "borrowed", schedule: { payments: "0" } });
        await button("Save loan").click();
        await expect(field("Amount")).toBeFocused();
        await expectNoProblems("New loan");
        await discard("New loan");

        for (const [name, action, title] of [
          ["Home Credit", "Edit", "Edit loan"],
          ["Ben", "Edit", "Edit loan"],
          ["Home Credit", "Delete", "Delete this loan?"],
        ] as const) {
          await loanRow(name).$(`button[aria-label^="${action} "]`).click();
          await expectNoProblems(title);
          await close(title);
        }
        for (const [name, title] of [
          ["Home Credit", "Record payment"],
          ["Ben", "Record money received"],
        ] as const) {
          await loanRow(name).$(`button=${title}`).click();
          const date = field(name === "Ben" ? "Date received" : "Date paid");
          await date.clearValue();
          await button("Save payment").click();
          await expect(date).toHaveAttribute("aria-invalid", "true");
          await expectNoProblems(title);
          await discard(title);
        }

        await loanRow("Home Credit").$('button[aria-label^="Edit "]').click();
        await button("Save changes").click();
        await dialog("Edit loan").waitForExist({ reverse: true });
        await expect(openLoanButton("Home Credit")).toBeDisplayed();
        await expectNoProblems();

        await openLoanButton("Home Credit").click();
        await expect(loanDetails("Home Credit")).toBeFocused();
        await expectNoProblems();
        await historyRows()[0]?.$('button[aria-label^="Delete "]').click();
        await expectNoProblems("Delete this payment?");
        await close("Delete this payment?");

        await openBudgets();
        await expect(budgetRow("Today")).toHaveText(/Due and not planned:\s*Phone ₱9\.00/);
        await expectNoProblems();

        await openHome();
        await expect(loansPanel()).toHaveText(/Home Credit.*Phone/s);
        await expectNoProblems();
      });
    }

    it("have headings in the right order", async () => {
      await openLoans();
      expect(await listHeadings()).toEqual([
        "h1 Loans",
        "h2 Loans",
        "h3 Home Credit",
        "h3 Phone",
        "h3 Ben",
      ]);
      await $('button[aria-label="Home Credit, open loan"]').click();
      await loanDetails("Home Credit").waitForDisplayed();
      expect(await listHeadings()).toEqual([
        "h1 Loans",
        "h2 Home Credit",
        "h3 Payments",
        "h3 History",
      ]);
    });

    it("make what is left the largest text of the details", async () => {
      const [largest, next] = await browser.execute(() =>
        [...document.querySelectorAll("main section *")]
          .filter(({ childElementCount }) => childElementCount === 0)
          .map((element) => ({
            text: element.textContent,
            size: Number.parseFloat(getComputedStyle(element).fontSize),
          }))
          .sort((first, second) => second.size - first.size),
      );

      expect(largest?.text).toBe("₱13,500.00 left");
      expect(largest?.size).toBeGreaterThan(next?.size ?? Number.NaN);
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

  describe("Budgets with the keyboard alone", () => {
    before(startWithoutAccounts);

    it("adds a budget after its errors, and copies and deletes it", async () => {
      await press("Go to Budget");
      await press("Add budget");
      expect((await readFocus()).name).toBe("Name (required)");
      await tabTo("Date range");
      // The driver's key presses cannot change a date or a list of options
      await chooseOption("Date range", "1 week");
      await expect(dialog("New budget").$('[aria-live="polite"]')).toHaveText(/ · 7 days$/);
      await chooseOption("Date range", "Custom range");
      await tabTo("Start date");
      await field("Start date").setValue("2026-12-24");
      await tabTo("End date");
      await field("End date").setValue("2026-12-23");
      await press("Save budget");
      await expect($("p=The end date cannot be before the start date.")).toBeDisplayed();
      await expect(field("Name")).toBeFocused();

      await browser.keys("Example");
      await tabTo("Date range");
      await chooseOption("Date range", "1 month");
      await tabTo("Expected income");
      await browser.keys("600");
      await tabTo("Category");
      await chooseOption("Category", "Food");
      await tabTo("Amount");
      await browser.keys("400");
      await expect($("p=₱200.00 left to plan")).toBeDisplayed();
      await press("Add category");
      expect((await readFocus()).name).toMatch(/^Category/);
      await press("Remove planned expense 2");
      expect((await readFocus()).name).toMatch(/^Category/);
      await press("Save budget");
      await expect(confirmation()).toHaveText(/Successfully added\s*Example/);
      await expect(button("Add budget")).toBeFocused();

      await press("Hide categories, Example");
      expect((await readFocus()).name).toBe("Show categories, Example");
      await press("Copy Example");
      await press("Save budget");
      // The notification can still be the one of the first budget, which says the same
      await dialog("New budget").waitForExist({ reverse: true });
      await expect(confirmation()).toHaveText(/Successfully added\s*Example/);
      expect((await readFocus()).name).toMatch(/^Copy Example/);
      expect(await listBudgets()).toEqual(["Example", "Example"]);

      await press("Delete Example");
      await expect(button("Keep budget")).toBeFocused();
      await press("Delete budget");
      await expect(confirmation()).toHaveText(/Successfully deleted\s*Example/);
      await expect($('section[aria-label="Budgets"]')).toBeFocused();
      expect(await listBudgets()).toEqual(["Example"]);
    });
  });

  // Steps 4 to 8 of the quickstart
  describe("Loans with the keyboard alone", () => {
    before(() =>
      startWithAccounts([
        { name: "BPI", type: "bank", startCentavos: 500_000 },
        { name: "GCash", type: "eWallet", startCentavos: 20_000 },
      ]),
    );

    it("adds an installment loan, is refused a payment, makes it, and opens the loan", async () => {
      await press("Loans");
      await press("Add loan");
      expect((await readFocus()).name).toBe("Installment loan");
      await tabTo("Store or lender");
      await browser.keys("Home Credit");
      await tabTo("Bill");
      await browser.keys("1500");
      await tabTo("Total payments");
      await browser.keys("12");
      await tabTo("Payments already made");
      await browser.keys([Key.Ctrl, "a"]);
      await browser.keys("4");
      await tabTo("Next payment due");
      // The driver's key presses cannot change a date or a list of options
      await field("Next payment due").setValue(dayFromToday(31));
      await expect($("p=Total: ₱18,000.00")).toBeDisplayed();
      await press("Save loan");
      await expect(confirmation()).toHaveText(/Successfully added\s*Home Credit/);
      await expect(button("Add loan")).toBeFocused();

      await press("Record payment, Home Credit");
      await dialog("Record payment").waitForDisplayed();
      await chooseOption("From what account", "GCash");
      await press("Save payment");
      await expect($("p*=This account has less than ₱1,500.00.")).toBeDisplayed();
      await expect(field("From what account")).toBeFocused();
      await chooseOption("From what account", "BPI");
      await press("Save payment");
      await dialog("Record payment").waitForExist({ reverse: true });
      expect((await readFocus()).name).toMatch(/^Record payment, Home Credit/);

      await press("Open loan Home Credit");
      await expect(loanDetails("Home Credit")).toBeFocused();
      await expect($("p*=5/12 paid")).toBeDisplayed();
      await press("Back to loans");
      expect((await readFocus()).name).toBe("Home Credit, open loan");
    });

    it("borrows with scheduled payments", async () => {
      await browser.keys([Key.Shift, Key.Tab]);
      await expect(button("Add loan")).toBeFocused();
      await browser.keys(Key.Enter);
      await dialog("New loan").waitForDisplayed();
      await chooseWithKeyboard("Personal loan");
      await tabTo("Amount");
      await browser.keys("3000");
      await tabTo("Who from");
      await browser.keys("Ana");
      await tabTo("To what account");
      await chooseOption("To what account", "GCash");
      await press("Scheduled payments");
      expect(await readFocus()).toEqual({ name: "Scheduled payments", isVisible: true });
      await tabTo("Number of payments");
      await browser.keys("3");
      await expect($("p=₱1,000.00 each payment")).toBeDisplayed();
      await press("Save loan");
      await dialog("New loan").waitForExist({ reverse: true });
      await expect(loanRow("Ana")).toHaveText(/0\/3 paid/);
    });

    it("lends, and records what is paid back, but not more than is left", async () => {
      await press("Add loan");
      await chooseWithKeyboard("Personal loan");
      await chooseWithKeyboard("I lent");
      await tabTo("Amount");
      await browser.keys("500");
      await tabTo("Who to");
      await browser.keys("Ben");
      await tabTo("From what account");
      await chooseOption("From what account", "GCash");
      await press("Save loan");
      await dialog("New loan").waitForExist({ reverse: true });

      const receive = async (amount: string) => {
        await press("Record money received, Ben");
        await tabTo("Amount");
        await browser.keys(amount);
        await press("Save payment");
      };
      await receive("200");
      await dialog("Record money received").waitForExist({ reverse: true });
      await expect(loanRow("Ben")).toHaveText(/₱200\.00 of ₱500\.00 paid/);
      await receive("400");
      await expect(field("Amount")).toBeFocused();
      await expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
      await browser.keys([Key.Ctrl, "a"]);
      await browser.keys("300");
      await press("Save payment");
      await dialog("Record money received").waitForExist({ reverse: true });
      await expect(loanRow("Ben").$("p=Paid")).toBeDisplayed();
      await press("Accounts");
      await expect(accountRow(2)).toHaveText(/GCash\s*₱3,200\.00/);
    });
  });
});
