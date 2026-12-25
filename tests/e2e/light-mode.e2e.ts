import { $, $$, browser, expect } from "@wdio/globals";
import { allowSavingLook, refuseSavingLook, restartApp, startWithBudgets, startWithMoney } from "./support/app";
import {
  addLoan,
  barButton,
  budgetsPanel,
  button,
  chooseLook,
  confirmation,
  dayFromToday,
  entryRow,
  expectLook,
  expectOnlyColorsOf,
  field,
  isInReach,
  LOOKS,
  type Look,
  logEntry,
  MODE_TOGGLE,
  modeToggle,
  openAccounts,
  openBudgets,
  openHome,
  openIncomeExpense,
  openLoans,
  openNewEntry,
  pointAt,
  pointAwayFrom,
  readBudgetReds,
  readColors,
  readFocus,
  readTextColor,
  recentRow,
  SAKURA_TOGGLE,
  sakuraToggle,
  setWindowSize,
  tooltip,
  waitUntilBarStops,
} from "./support/screen";

const PAGES = [openHome, openIncomeExpense, openAccounts, openBudgets, openLoans] as const;

const STANDARD_DARK: Look = { mode: "dark", theme: "standard" };
const SAKURA_DARK: Look = { mode: "dark", theme: "sakura" };
const STANDARD_LIGHT: Look = { mode: "light", theme: "standard" };
const SAKURA_LIGHT: Look = { mode: "light", theme: "sakura" };

const GREEN = "rgb(22, 101, 52)";
const RED = { standard: "rgb(176, 25, 25)", sakura: "rgb(184, 29, 0)" };

const MESSAGE = "Not saved. It lasts until you close Pocket.";
const message = () => $('nav [role="alert"]');

function readBox(query: string) {
  return browser.execute((selector: string) => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return { left: box?.left, width: box?.width, height: box?.height, bottom: box?.bottom };
  }, query);
}

/** Moves focus without the pointer. Both change colors, so they have to be at the same place each time. */
function focus(query: string) {
  return browser.execute((selector: string) => document.querySelector<HTMLElement>(selector)?.focus(), query);
}

/** What was clicked last still has focus, and so its own tooltip. */
function removeFocus() {
  return browser.execute(() => (document.activeElement as HTMLElement | null)?.blur());
}

describe("The light mode", () => {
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

  it("is off at first, with its toggle directly above Sakura Mode", async () => {
    await openHome();

    await expectLook(STANDARD_DARK);
    await expect(modeToggle()).toHaveText("Dark Mode");
    expect(await isInReach(MODE_TOGGLE)).toEqual({ canBePressed: true, canHaveFocus: true });
    const [mode, sakura] = [await readBox(MODE_TOGGLE), await readBox(SAKURA_TOGGLE)];
    expect(sakura.bottom).toBe(760 - 12);
    expect(mode).toEqual({ ...sakura, bottom: 760 - 12 - (sakura.height ?? 0) });
    await expectOnlyColorsOf(STANDARD_DARK);
  });

  it("turns every page light at once, and back to exactly how it was", async () => {
    for (const open of PAGES) {
      await open();
      await modeToggle().moveTo();
      await focus(MODE_TOGGLE);
      const before = await readColors();

      await modeToggle().click();
      await expect(modeToggle()).toHaveText("Light Mode");
      await expectLook(STANDARD_LIGHT);
      await expectOnlyColorsOf(STANDARD_LIGHT);
      expect(await browser.execute(() => getComputedStyle(document.documentElement).colorScheme)).toBe("light");

      await modeToggle().click();
      await expect(modeToggle()).toHaveText("Dark Mode");
      await expectOnlyColorsOf(STANDARD_DARK);
      expect(await readColors()).toEqual(before);
    }
  });

  it("goes with either theme, and each toggle changes only its own part", async () => {
    await openHome();
    await sakuraToggle().moveTo();
    await focus(SAKURA_TOGGLE);
    const standardBefore = await readColors();
    await sakuraToggle().click();
    const sakuraBefore = await readColors();

    for (const [toggle, expected] of [
      [modeToggle, SAKURA_LIGHT],
      [sakuraToggle, STANDARD_LIGHT],
      [sakuraToggle, SAKURA_LIGHT],
      [modeToggle, SAKURA_DARK],
    ] as const) {
      await toggle().click();
      await expectLook(expected);
      await expectOnlyColorsOf(expected);
    }

    // Both dark looks are as they were
    await sakuraToggle().moveTo();
    await focus(SAKURA_TOGGLE);
    expect(await readColors()).toEqual(sakuraBefore);
    await sakuraToggle().click();
    await expectLook(STANDARD_DARK);
    expect(await readColors()).toEqual(standardBefore);
  });

  it("keeps the scroll position and focus, and shows no notification", async () => {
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

    await modeToggle().click();

    await expectLook(STANDARD_LIGHT);
    expect(await readScrollTop()).toBe(120);
    expect((await readFocus()).name).toBe("Light Mode");
    await expect(confirmation()).toHaveText("");
    // Said to screen readers instead
    await expect($("nav [aria-live]")).toHaveText("Light Mode is on", { trim: true });
  });

  for (const look of [STANDARD_LIGHT, SAKURA_LIGHT]) {
    it(`covers forms, errors, questions, and notifications in the ${look.theme} theme, and is out of reach behind them`, async () => {
      await chooseLook(look);
      for (const open of PAGES) {
        await open();
        await expectOnlyColorsOf(look);
      }
      await openIncomeExpense();
      await openNewEntry();
      await button("Save expense").click();
      await expect(field("Amount")).toHaveAttribute("aria-invalid", "true");
      await expectOnlyColorsOf(look);
      expect(await isInReach(MODE_TOGGLE)).toEqual({ canBePressed: false, canHaveFocus: false });
      await button("Cancel").click();

      await logEntry({ amount: "5", category: "Food" });
      await expect(confirmation()).toHaveText(/Successfully logged/);
      await expectOnlyColorsOf(look);

      await entryRow(1).$('button[aria-label^="Delete "]').click();
      await button("Keep entry").waitForDisplayed();
      await expectOnlyColorsOf(look);
      expect(await readTextColor(button("Delete entry"))).toBe("rgb(255, 255, 255)");
      await button("Keep entry").click();
    });

    it(`keeps green for income and red for spending above a budget in the ${look.theme} theme`, async () => {
      await chooseLook(look);
      await openIncomeExpense();
      await logEntry({ type: "Income", amount: "2", category: "Gifts" });
      await openHome();
      expect(await readTextColor(recentRow(1).$("p.text-income"))).toBe(GREEN);
      await openBudgets();
      await expect(budgetsPanel()).toHaveText(/over/i);
      const reds = await readBudgetReds();
      expect(reds.length).toBeGreaterThan(0);
      expect([...new Set(reds)]).toEqual([RED[look.theme]]);
    });
  }
});

describe("The chosen look", () => {
  before(async () => {
    await startWithMoney();
    await setWindowSize(1000, 760);
  });

  /** What the page knew before the app was loaded. */
  const readStart = () =>
    browser.execute(() => {
      const [script] = performance.getEntriesByType("resource").filter(({ name }) => name.endsWith("/mark-mode.js"));
      const [firstPaint] = performance.getEntriesByType("paint");
      return {
        given: (window as { POCKET_MODE?: string }).POCKET_MODE,
        // Only mark-mode.js changes this
        marked: document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content,
        isMarkedBeforeDrawing:
          !script || !firstPaint || (script as PerformanceResourceTiming).responseEnd <= firstPaint.startTime,
        systemIsLight: matchMedia("(prefers-color-scheme: light)").matches,
      };
    });

  for (const look of [STANDARD_LIGHT, SAKURA_LIGHT, SAKURA_DARK, STANDARD_DARK]) {
    it(`is there from the first moment after closing the app: ${look.mode} and ${look.theme}`, async () => {
      await chooseLook(look);

      await restartApp();

      await expectLook(look);
      await expectOnlyColorsOf(look);
      expect(await readStart()).toEqual({
        given: look.mode,
        marked: look.mode,
        isMarkedBeforeDrawing: true,
        systemIsLight: look.mode === "light",
      });
    });
  }

  it("also changes what the system draws while the app is open", async () => {
    const isSystemLight = () => browser.execute(() => matchMedia("(prefers-color-scheme: light)").matches);

    await chooseLook(STANDARD_LIGHT);
    await browser.waitUntil(isSystemLight, { timeoutMsg: "The window never became light" });
    await chooseLook(STANDARD_DARK);
    await browser.waitUntil(async () => !(await isSystemLight()), { timeoutMsg: "The window stayed light" });
  });

  it("is the last one after many quick presses of both toggles", async () => {
    await browser.execute(
      async (first: string, second: string) => {
        for (let count = 0; count < 9; count += 1) {
          for (const query of [first, second]) {
            document.querySelector<HTMLElement>(query)?.click();
            await new Promise((resolve) => setTimeout(resolve));
          }
        }
      },
      MODE_TOGGLE,
      SAKURA_TOGGLE,
    );
    await expectLook(SAKURA_LIGHT);

    // Right after the last press
    await restartApp();

    await expectLook(SAKURA_LIGHT);
  });

  it("stays when it cannot be saved, with one message until it is saved", async () => {
    await chooseLook(STANDARD_DARK);
    refuseSavingLook();
    await modeToggle().click();
    await expect(message()).toHaveText(MESSAGE);
    await sakuraToggle().click();
    await expectLook(SAKURA_LIGHT);
    await expect($$('nav [role="alert"]')).toBeElementsArrayOfSize(1);
    await expect(confirmation()).toHaveText("");
    await openAccounts();
    await expect(message()).toBeDisplayed();

    allowSavingLook();
    await sakuraToggle().click();
    await expectLook(STANDARD_LIGHT);
    await expect(message()).not.toBeExisting();

    await restartApp();
    await expectLook(STANDARD_LIGHT);
  });
});

describe("The toggle for the mode in every form of the navigation bar", () => {
  const readBar = () =>
    browser.execute(() => ({
      isExpanded: document.querySelector("header button[aria-expanded]")?.ariaExpanded,
      isInert: document.querySelector("nav")?.inert,
    }));
  const readIcon = () =>
    browser.execute((query: string) => document.querySelector(`${query} path`)?.getAttribute("d"), MODE_TOGGLE);

  before(async () => {
    await startWithMoney();
    await setWindowSize(1000, 760);
  });

  it("is only its icon in the strip, which keeps its form", async () => {
    await barButton().click();
    await waitUntilBarStops();
    expect(await isInReach(MODE_TOGGLE)).toEqual({ canBePressed: true, canHaveFocus: true });
    const [mode, sakura] = [await readBox(MODE_TOGGLE), await readBox(SAKURA_TOGGLE)];
    expect(mode).toEqual({ ...sakura, bottom: 760 - 12 - (sakura.height ?? 0) });
    const moon = await readIcon();
    await removeFocus();
    await pointAt(MODE_TOGGLE);
    await expect(tooltip()).toHaveText("Dark Mode");

    await modeToggle().click();

    await expectLook(STANDARD_LIGHT);
    await expect(tooltip()).toHaveText("Light Mode");
    expect(await readIcon()).not.toBe(moon);
    expect(await readBar()).toEqual({ isExpanded: "false", isInert: false });
    await pointAwayFrom(MODE_TOGGLE);
  });

  it("says in the tooltip of the strip which choice could not be saved", async () => {
    refuseSavingLook();
    await modeToggle().click();
    await expectLook(STANDARD_DARK);
    await pointAt(MODE_TOGGLE);
    await expect(tooltip()).toHaveText("Dark Mode (could not be saved)");
    await pointAwayFrom(MODE_TOGGLE);
    await removeFocus();
    await pointAt(SAKURA_TOGGLE);
    await expect(tooltip()).toHaveText("Sakura Mode");
    await pointAwayFrom(SAKURA_TOGGLE);
    allowSavingLook();
    await modeToggle().click();
    await expectLook(STANDARD_LIGHT);
    await expect(message()).not.toBeExisting();
  });

  it("leaves the open bar of a narrow window open, and says the same at every width", async () => {
    await setWindowSize(360, 480);
    await waitUntilBarStops();
    await expectLook(STANDARD_LIGHT);
    await barButton().click();
    await waitUntilBarStops();

    await sakuraToggle().click();
    await modeToggle().click();

    await expectLook(SAKURA_DARK);
    expect(await readBar()).toEqual({ isExpanded: "true", isInert: false });
    for (const [width, height] of [
      [767, 640],
      [768, 480],
      [1000, 760],
    ] as const) {
      await setWindowSize(width, height);
      await waitUntilBarStops();
      await expectLook(SAKURA_DARK);
    }
  });

  it("goes through all four looks", async () => {
    for (const look of [...LOOKS, ...LOOKS.toReversed()]) {
      await chooseLook(look);
    }
  });
});
