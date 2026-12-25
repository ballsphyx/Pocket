import { $, browser, expect } from "@wdio/globals";
import {
  allowSavingTheme,
  refuseSavingTheme,
  restartApp,
  startWithBudgets,
  startWithMoney,
} from "./support/app";
import {
  addLoan,
  barButton,
  budgetsPanel,
  button,
  confirmation,
  dayFromToday,
  entryRow,
  field,
  isInReach,
  logEntry,
  openAccounts,
  openBudgets,
  openHome,
  openIncomeExpense,
  openLoans,
  openNewEntry,
  pointAt,
  pointAwayFrom,
  readTheme,
  recentRow,
  sakuraToggle,
  setWindowSize,
  tooltip,
  waitUntilBarStops,
} from "./support/screen";

const PAGES = [
  openHome,
  openIncomeExpense,
  openAccounts,
  openBudgets,
  openLoans,
] as const;

const TOGGLE = 'nav button[role="switch"]';
const RED = { standard: "rgb(255, 160, 160)", sakura: "rgb(255, 144, 112)" };
const GREEN = "rgb(74, 222, 128)";

/** Every color of every element on screen, in order, with what is drawn before and after it. */
function readColors(): Promise<string[]> {
  return browser.execute(() => {
    const names = [
      "color",
      "background-color",
      "background-image",
      "border-top-color",
      "border-bottom-color",
      "outline-color",
      "text-decoration-color",
      "box-shadow",
      "fill",
      "stroke",
    ];
    return [document.body, ...document.querySelectorAll("body *")].map((element) =>
      ["", "::before", "::after", "::placeholder"]
        .flatMap((part) => {
          const style = getComputedStyle(element, part || null);
          return names.map((name) => style.getPropertyValue(name));
        })
        .join(" "),
    );
  });
}

/** Colors that only one of the themes has: its text, controls, borders, glass, and red. */
const ONLY_IN = {
  standard:
    /rgb\(250, 250, 250\)|rgb\(212, 212, 212\)|rgb\(188, 188, 188\)|rgb\(153, 153, 153\)|rgb\(28, 28, 28\)|rgb\(255, 160, 160\)|rgba\(255, 255, 255, 0?\.\d+\)/g,
  sakura:
    /rgb\(255, 138, 200\)|rgb\(242, 111, 180\)|rgb\(255, 245, 250\)|rgb\(217, 179, 200\)|rgb\(192, 138, 168\)|rgb\(33, 22, 28\)|rgb\(255, 144, 112\)|rgba\(255, 150, 200, 0?\.\d+\)/g,
};

/** Fails when anything on screen has a color of the other theme, or nothing has one of this theme. */
async function expectOnlyColorsOf(theme: "standard" | "sakura") {
  const other = theme === "sakura" ? "standard" : "sakura";
  const colors = (await readColors()).join(" ");
  expect(await readTheme()).toBe(theme);
  expect([...new Set(colors.match(ONLY_IN[other]))]).toEqual([]);
  expect(new Set(colors.match(ONLY_IN[theme])).size).toBeGreaterThan(3);
}

/** The color of the text that an element shows. */
async function readTextColor(element: ReturnType<typeof $>) {
  const { value } = await element.getCSSProperty("color");
  return value?.replace(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*1\)$/, "rgb($1, $2, $3)").replace(/,\s*/g, ", ");
}

describe("Sakura Mode", () => {
  before(async () => {
    await startWithBudgets([
      {
        name: "This week",
        startDate: dayFromToday(-3),
        endDate: dayFromToday(3),
        expectedIncomeCentavos: 100_000,
        planned: { food: 1_000 },
      },
    ]);
    await setWindowSize(1000, 760);
    await openLoans();
    await addLoan({
      kind: "installment",
      name: "Home Credit",
      bill: "10",
      totalPayments: "2",
      nextDueDate: dayFromToday(-5),
    });
    await openIncomeExpense();
    await logEntry({ amount: "50", category: "Food" });
  });

  it("is off at first, at the bottom of the navigation bar", async () => {
    await openHome();

    await expect(sakuraToggle()).toHaveText("Sakura Mode");
    await expect(sakuraToggle()).toHaveAttribute("aria-checked", "false");
    expect(await isInReach(TOGGLE)).toEqual({ canBePressed: true, canHaveFocus: true });
    const bottom = await browser.execute(
      (query: string) => document.querySelector(query)?.getBoundingClientRect().bottom,
      TOGGLE,
    );
    expect(bottom).toBe(760 - 12);
    await expectOnlyColorsOf("standard");
  });

  it("turns every page black and pink at once, and back to exactly how it was", async () => {
    for (const open of PAGES) {
      await open();
      // The pointer and focus change colors too, so both are at the same place each time
      await browser.execute((query: string) => document.querySelector<HTMLElement>(query)?.focus(), TOGGLE);
      const before = await readColors();

      await sakuraToggle().click();
      await expect(sakuraToggle()).toHaveAttribute("aria-checked", "true");
      await expectOnlyColorsOf("sakura");

      await sakuraToggle().click();
      await expectOnlyColorsOf("standard");
      expect(await readColors()).toEqual(before);
    }
  });

  it("keeps the scroll position, and shows no notification", async () => {
    await openIncomeExpense();
    for (let count = 0; count < 9; count += 1) {
      await logEntry({ type: "Income", amount: "1", category: "Gifts" });
    }
    await openHome();
    await expect(confirmation()).toHaveText("", { wait: 8_000 });
    const list = 'section[aria-label="Recently added"] > :last-child';
    const readScrollTop = () =>
      browser.execute((query: string) => document.querySelector(query)?.scrollTop, list);
    await browser.execute((query: string) => document.querySelector(query)?.scrollTo(0, 120), list);
    expect(await readScrollTop()).toBe(120);

    await sakuraToggle().click();

    expect(await readTheme()).toBe("sakura");
    expect(await readScrollTop()).toBe(120);
    await expect(confirmation()).toHaveText("");
  });

  it("applies to forms, errors, questions, and notifications, and is out of reach behind them", async () => {
    await openIncomeExpense();
    await openNewEntry();
    await button("Save expense").click();
    await expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
    await expectOnlyColorsOf("sakura");
    expect(await isInReach(TOGGLE)).toEqual({ canBePressed: false, canHaveFocus: false });
    await button("Cancel").click();

    await logEntry({ amount: "5", category: "Food" });
    await expect(confirmation()).toHaveText(/Successfully logged/);
    await expectOnlyColorsOf("sakura");

    await entryRow(1).$('button[aria-label^="Delete "]').click();
    await button("Keep entry").waitForDisplayed();
    await expectOnlyColorsOf("sakura");
    await button("Keep entry").click();
  });

  it("keeps green for income, and has a red of its own for spending above a budget", async () => {
    await openIncomeExpense();
    await logEntry({ type: "Income", amount: "2", category: "Gifts" });
    const readBudgetReds = () =>
      browser.execute(() =>
        [...document.querySelectorAll('section[aria-label="Budgets"] .text-danger')].map(
          (element) => getComputedStyle(element).color,
        ),
      );
    for (const theme of ["sakura", "standard"] as const) {
      if ((await readTheme()) !== theme) {
        await sakuraToggle().click();
      }
      await openHome();
      expect(await readTextColor(recentRow(1).$("p.text-income"))).toBe(GREEN);
      await openBudgets();
      await expect(budgetsPanel()).toHaveText(/over/i);
      const reds = await readBudgetReds();
      expect(reds.length).toBeGreaterThan(0);
      expect([...new Set(reds)]).toEqual([RED[theme]]);
    }
  });
});

const MESSAGE = "This choice could not be saved. It lasts until you close Pocket.";
const message = () => $('nav [role="alert"]');

async function expectTheme(theme: "standard" | "sakura") {
  await expect(sakuraToggle()).toHaveAttribute("aria-checked", String(theme === "sakura"));
  expect(await readTheme()).toBe(theme);
}

describe("The chosen theme", () => {
  before(async () => {
    await startWithMoney();
    await setWindowSize(1000, 760);
  });

  it("is there again after closing the app, in both directions", async () => {
    await expectTheme("standard");
    for (const theme of ["sakura", "standard"] as const) {
      await sakuraToggle().click();
      await expectTheme(theme);

      await restartApp();

      await expectTheme(theme);
    }
  });

  it("is the last one after many quick presses", async () => {
    await browser.execute(async (query: string) => {
      for (let count = 0; count < 9; count += 1) {
        document.querySelector<HTMLElement>(query)?.click();
        await new Promise((resolve) => setTimeout(resolve));
      }
    }, TOGGLE);
    await expectTheme("sakura");

    await restartApp();

    await expectTheme("sakura");
  });

  it("stays when it cannot be saved, with a message until a choice is saved", async () => {
    refuseSavingTheme();
    await sakuraToggle().click();
    await expectTheme("standard");
    await expect(message()).toHaveText(MESSAGE);
    await expect(confirmation()).toHaveText("");
    await openAccounts();
    await expect(message()).toBeDisplayed();

    allowSavingTheme();
    await sakuraToggle().click();
    await expectTheme("sakura");
    await expect(message()).not.toBeExisting();
    await sakuraToggle().click();
    await expectTheme("standard");
    await expect(message()).not.toBeExisting();

    await restartApp();
    await expectTheme("standard");
  });
});

describe("The toggle in every form of the navigation bar", () => {
  const readBar = () =>
    browser.execute(() => {
      const bar = document.querySelector("nav");
      return { isExpanded: document.querySelector("header button[aria-expanded]")?.ariaExpanded, isInert: bar?.inert };
    });

  before(async () => {
    await startWithMoney();
    await setWindowSize(1000, 760);
  });

  it("is only the blossom in the strip, which keeps its form", async () => {
    await barButton().click();
    await waitUntilBarStops();
    expect(await isInReach(TOGGLE)).toEqual({ canBePressed: true, canHaveFocus: true });
    const [toggle, lastPage] = await browser.execute(() =>
      ['[role="switch"]', "button:not([role])"].map((query) => {
        const box = [...document.querySelectorAll(`nav ${query}`)].at(-1)?.getBoundingClientRect();
        return { left: box?.left, width: box?.width, height: box?.height, bottom: box?.bottom };
      }),
    );
    expect(toggle).toEqual({
      left: lastPage?.left,
      width: lastPage?.width,
      height: lastPage?.height,
      bottom: 760 - 12,
    });

    await sakuraToggle().click();

    await expectTheme("sakura");
    expect(await readBar()).toEqual({ isExpanded: "false", isInert: false });
    await pointAt(TOGGLE);
    await expect(tooltip()).toHaveText("Sakura Mode");
    await pointAwayFrom(TOGGLE);
  });

  it("says in the tooltip of the strip that a choice could not be saved", async () => {
    refuseSavingTheme();
    await sakuraToggle().click();
    await expectTheme("standard");
    await pointAt(TOGGLE);
    await expect(tooltip()).toHaveText("Sakura Mode (could not be saved)");
    await pointAwayFrom(TOGGLE);
    allowSavingTheme();
    await sakuraToggle().click();
    await expect(message()).not.toBeExisting();
    await expectTheme("sakura");
  });

  it("leaves the open bar of a narrow window open, and is the same at every width", async () => {
    await setWindowSize(360, 480);
    await waitUntilBarStops();
    expect(await readBar()).toEqual({ isExpanded: "false", isInert: true });
    await expectTheme("sakura");
    await barButton().click();
    await waitUntilBarStops();

    await sakuraToggle().click();

    await expectTheme("standard");
    expect(await readBar()).toEqual({ isExpanded: "true", isInert: false });
    for (const [width, height] of [
      [767, 640],
      [768, 640],
      [1000, 760],
    ] as const) {
      await setWindowSize(width, height);
      await waitUntilBarStops();
      await expectTheme("standard");
    }
  });
});
