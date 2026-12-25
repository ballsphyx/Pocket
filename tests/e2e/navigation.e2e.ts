import { isDeepStrictEqual } from "node:util";
import { $, $$, browser, expect } from "@wdio/globals";
import { Key } from "webdriverio";
import { restartApp, startWithAccounts, startWithExpenses, startWithoutEntries } from "./support/app";
import {
  barButton,
  button,
  confirmation,
  dialog,
  entryRow,
  entryRows,
  isInReach,
  logEntry,
  openHome,
  openIncomeExpense,
  openNewEntry,
  pageButton,
  pocketName,
  pointAt,
  pointAwayFrom,
  pressEscape,
  readFocus,
  recentRow,
  setWindowSize,
  tabTo,
  tooltip,
  totalBalance,
  waitUntilBarStops,
} from "./support/screen";

const BAR_BUTTON = 'header button[aria-label="Navigation bar"]';
const PAGE_BUTTON = 'nav button:not([role="switch"])';
const POCKET_NAME = 'header button[aria-label^="Pocket"]';
const IN_REACH = { canBePressed: true, canHaveFocus: true };
const OUT_OF_REACH = { canBePressed: false, canHaveFocus: false };

function readScrollPosition(selector: string) {
  return browser.execute(
    (query: string) => document.querySelector(query)?.scrollTop ?? Number.NaN,
    selector,
  );
}

function scrollDown(selector: string) {
  return browser.execute(
    (query: string) => document.querySelector(query)?.scrollTo(0, 200),
    selector,
  );
}

describe("Moving between pages", () => {
  before(async () => {
    await startWithoutEntries();
    await setWindowSize(1000, 760);
  });

  it("opens Income/Expense, one of five page buttons, and marks it", async () => {
    await expect($$(PAGE_BUTTON)).toBeElementsArrayOfSize(5);
    await expect(pageButton()).not.toHaveAttribute("aria-current");

    await openIncomeExpense();

    await expect(pageButton()).toHaveAttribute("aria-current", "page");
    await expect(button("Log")).toBeDisplayed();
  });

  it("returns home with the Home button", async () => {
    await pageButton("Home").click();

    await expect($("h1")).toHaveText("Home");
    await expect(pageButton("Home")).toHaveAttribute("aria-current", "page");
    await openIncomeExpense();
  });

  it("returns home with the Pocket name, where the new entry is", async () => {
    await logEntry({ type: "Income", amount: "100", category: "Gifts" });
    await logEntry({ amount: "12.50", category: "Food" });

    await openHome();

    await expect(pageButton()).not.toHaveAttribute("aria-current");
    await expect(pocketName()).toHaveAttribute("aria-current", "page");
    await expect(recentRow(1)).toHaveText(/₱12\.50/);
    await expect(totalBalance()).toHaveText(/₱87\.50/);
    // It was logged less than 5 seconds ago
    await expect(confirmation()).toHaveText(/Successfully logged/);
  });

  it("says what the Pocket name does when it is pointed at", async () => {
    await pointAt(POCKET_NAME);
    await expect(tooltip()).toHaveText("Go to home page");

    await pointAwayFrom(POCKET_NAME);
    await expect(tooltip()).not.toBeExisting();
  });

  it("cannot be done while a form or question is open", async () => {
    await openIncomeExpense();
    expect(await isInReach(POCKET_NAME)).toEqual(IN_REACH);
    expect(await isInReach(PAGE_BUTTON)).toEqual(IN_REACH);

    await openNewEntry();
    expect(await isInReach(POCKET_NAME)).toEqual(OUT_OF_REACH);
    expect(await isInReach(PAGE_BUTTON)).toEqual(OUT_OF_REACH);
    await pressEscape();
    await dialog("New entry").waitForExist({ reverse: true });

    await entryRow(1).$('button[aria-label^="Delete "]').click();
    await dialog("Delete this entry?").waitForDisplayed();
    expect(await isInReach(POCKET_NAME)).toEqual(OUT_OF_REACH);
    expect(await isInReach(PAGE_BUTTON)).toEqual(OUT_OF_REACH);
    await pressEscape();
    await dialog("Delete this entry?").waitForExist({ reverse: true });

    expect(await isInReach(PAGE_BUTTON)).toEqual(IN_REACH);
  });

  it("works with the keyboard alone, and says which page has opened", async () => {
    await openHome();
    await tabTo("Income/Expense");
    await browser.keys(Key.Enter);
    await expect(button("Log")).toBeDisplayed();
    expect(await readFocus()).toEqual({ name: "Income/Expense", isVisible: true });
    await expect($("main")).toBeFocused();

    // The next stop is the first control of the page
    await browser.keys(Key.Tab);
    expect((await readFocus()).name).toBe("Log entry");

    await tabTo("Pocket, go to home page");
    await expect(tooltip()).toHaveText("Go to home page");
    await browser.keys(Key.Enter);
    await expect(totalBalance()).toBeDisplayed();
    expect(await readFocus()).toEqual({ name: "Home", isVisible: true });
    await expect(tooltip()).not.toBeExisting();
  });

  it("starts at the top of each page, with older entries still revealed", async () => {
    await startWithExpenses(250);
    await setWindowSize(1000, 480);
    await openIncomeExpense();
    await button("Show more").click();
    await expect(entryRows()).toBeElementsArrayOfSize(200);
    const list = 'section[aria-label="Entries"] > div:last-child';
    await scrollDown(list);
    expect(await readScrollPosition(list)).toBe(200);

    const recent = 'section[aria-label="Recently added"] > div:last-child';
    await openHome();
    expect(await readScrollPosition(recent)).toBe(0);
    await scrollDown(recent);
    expect(await readScrollPosition(recent)).toBe(200);

    await openIncomeExpense();
    await expect(entryRows()).toBeElementsArrayOfSize(200);
    expect(await readScrollPosition(list)).toBe(0);

    await openHome();
    expect(await readScrollPosition(recent)).toBe(0);
  });
});

/** What a user sees of the navigation bar and the page beside it, in pixels. */
function readBar() {
  return browser.execute(() => {
    const [bar, page, barButton, name] = [
      "nav",
      "main",
      'header button[aria-label="Navigation bar"]',
      'header button[aria-label^="Pocket"]',
    ].map((selector) => document.querySelector<HTMLElement>(selector));
    if (!bar || !page || !barButton || !name) {
      throw new Error("The bar, the page, or one of the bar's buttons is missing");
    }
    const { left, right, top, bottom, width } = bar.getBoundingClientRect();
    const isInside = (element: HTMLElement) => {
      const box = element.getBoundingClientRect();
      return box.left >= left && box.right <= right && box.top >= top && box.bottom <= bottom;
    };
    const pageBox = page.getBoundingClientRect();
    const buttonBox = barButton.getBoundingClientRect();
    return {
      form: { left, right, width, visibility: getComputedStyle(bar).visibility },
      page: { left: pageBox.left, width: pageBox.width },
      button: { left: buttonBox.left, right: buttonBox.right, top: buttonBox.top },
      isExpanded: barButton.getAttribute("aria-expanded"),
      fillsHeight: top === 0 && bottom === window.innerHeight,
      holdsNameAndButton: isInside(name) && isInside(barButton),
    };
  });
}

const FULL = { left: 0, right: 224, width: 224, visibility: "visible" };
/** The rest of the bar is outside the window. */
const STRIP = { left: -160, right: 64, width: 224, visibility: "visible" };
/** In a narrow window, the bar is as wide as the window. */
const covering = (width: number) => ({ left: 0, right: width, width, visibility: "visible" });
const hiddenIn = (width: number) => ({ left: -width, right: 0, width, visibility: "hidden" });

/** Waits until the bar has stopped moving, and returns what is on screen then. */
async function waitForBar(expected: typeof FULL) {
  await browser.waitUntil(
    async () => isDeepStrictEqual((await readBar()).form, expected),
    { interval: 20, timeoutMsg: `The bar never became ${JSON.stringify(expected)}` },
  );
  await waitUntilBarStops();
  return readBar();
}

/** Presses the bar's button again and again, faster than the bar moves, and watches each frame. */
async function toggleRepeatedly(times: number) {
  await browser.execute((count: number) => {
    const page = document.querySelector<HTMLElement>("main");
    const button = document.querySelector<HTMLElement>('header button[aria-label="Navigation bar"]');
    const cards = document.querySelector<HTMLElement>('main ul[aria-label="Accounts"]');
    const result = {
      widths: [] as number[],
      positions: [] as number[],
      cardTops: [] as number[],
      isDone: false,
    };
    Object.assign(window, { toggling: result });
    let presses = 0;
    let nextPress = 0;
    function watchFrame(now: number) {
      if (!page || !button) {
        return;
      }
      result.widths.push(page.offsetWidth);
      result.positions.push(page.getBoundingClientRect().left);
      result.cardTops.push(cards?.offsetTop ?? Number.NaN);
      if (presses === count) {
        result.isDone = true;
        return;
      }
      if (now >= nextPress) {
        button.click();
        presses += 1;
        nextPress = now + 100;
      }
      requestAnimationFrame(watchFrame);
    }
    requestAnimationFrame(watchFrame);
  }, times);
  const read = () =>
    browser.execute(
      () =>
        (
          window as unknown as {
            toggling: {
              widths: number[];
              positions: number[];
              cardTops: number[];
              isDone: boolean;
            };
          }
        ).toggling,
    );
  await browser.waitUntil(async () => (await read()).isDone);
  const { widths, positions, cardTops } = await read();
  return {
    widths: [...new Set(widths)],
    positions: new Set(positions).size,
    /** Where the accounts of the home page were, from the top of the page. */
    cardTops: [...new Set(cardTops)],
  };
}

describe("Collapsing and expanding the navigation bar", () => {
  describe("in a wide window", () => {
    before(async () => {
      await startWithoutEntries();
      await setWindowSize(1000, 760);
    });

    it("shrinks it to icons, gives its space to the page, and brings it back", async () => {
      const full = await waitForBar(FULL);
      expect(full.isExpanded).toBe("true");
      expect(full.page).toEqual({ left: 224, width: 776 });
      expect(full).toMatchObject({ fillsHeight: true, holdsNameAndButton: true });

      await barButton().click();
      const strip = await waitForBar(STRIP);
      expect(strip.isExpanded).toBe("false");
      expect(strip.page).toEqual({ left: 64, width: 936 });
      expect(strip).toMatchObject({ fillsHeight: true, holdsNameAndButton: true });

      await barButton().click();
      expect(await waitForBar(FULL)).toEqual(full);
    });

    it("lays the page out only once, however often it is toggled, so that it never stutters", async () => {
      const full = await waitForBar(FULL);

      const { widths, positions } = await toggleRepeatedly(8);

      // It makes room by sliding. A new width in every frame is what stutters
      expect(widths).toEqual([776, 936]);
      // Between its two resting places there are others, unless the system asks for less motion
      if (await browser.execute(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) {
        expect(positions).toBe(2);
      } else {
        expect(positions).toBeGreaterThan(2);
      }
      expect(await waitForBar(FULL)).toEqual(full);
    });

    it("moves for 200 milliseconds, or not at all when less motion is asked for", async () => {
      const { durations, isMotionReduced } = await browser.execute(() => {
        const bar = document.querySelector("nav");
        return {
          durations: bar && getComputedStyle(bar).transitionDuration.split(", "),
          isMotionReduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
        };
      });

      // One for each of the properties that can move
      expect([...new Set(durations)]).toEqual([isMotionReduced ? "0s" : "0.2s"]);
    });

    it("says what its button will do", async () => {
      await pointAt(BAR_BUTTON);
      await expect(tooltip()).toHaveText("Collapse navigation bar");

      await barButton().click();
      await expect(tooltip()).toHaveText("Expand navigation bar");

      await pressEscape();
      await expect(tooltip()).not.toBeExisting();
      await pointAwayFrom(BAR_BUTTON);
    });

    it("shows the name of an icon, which opens its page and leaves the strip", async () => {
      await waitForBar(STRIP);
      await pointAt(PAGE_BUTTON);
      await expect(tooltip()).toHaveText("Home");
      await pointAwayFrom(PAGE_BUTTON);
      await expect(tooltip()).not.toBeExisting();

      // One action is enough in a wide window
      await pageButton().click();

      await expect(button("Log")).toBeDisplayed();
      await expect(pageButton()).toHaveAttribute("aria-current", "page");
      await waitForBar(STRIP);
    });

    it("works with the keyboard alone, with focus staying on its button", async () => {
      await tabTo("Navigation bar");
      await expect(tooltip()).toHaveText("Expand navigation bar");
      await browser.keys(Key.Enter);

      expect((await waitForBar(FULL)).isExpanded).toBe("true");
      await expect(barButton()).toBeFocused();

      await browser.keys(Key.Enter);
      await waitForBar(STRIP);
      await tabTo("Income/Expense");
      await expect(tooltip()).toHaveText("Income/Expense");
    });

    it("is shown in full again after a restart", async () => {
      await restartApp();
      await setWindowSize(1000, 760);

      await waitForBar(FULL);
    });
  });

  describe("on the home page with 5 accounts", () => {
    before(() =>
      startWithAccounts(
        [1, 2, 3, 4, 5].map((number) => ({ name: `Account ${number}`, type: "bank" as const })),
      ),
    );

    for (const { width, places, widths } of [
      { width: 1000, places: 1, widths: [776, 936] },
      // Here the accounts are beside the Total Balance only while the bar is a strip
      { width: 800, places: 2, widths: [576, 736] },
    ]) {
      it(`lays the page out only once in a window ${width} pixels wide`, async () => {
        await setWindowSize(width, 760);
        await waitForBar(FULL);

        const toggled = await toggleRepeatedly(8);

        expect(toggled.widths).toEqual(widths);
        expect(toggled.cardTops).toHaveLength(places);
        await waitForBar(FULL);
      });
    }
  });

  describe("in a narrow window", () => {
    before(async () => {
      await startWithoutEntries();
      await setWindowSize(360, 640);
    });

    async function openBar() {
      await barButton().click();
      return waitForBar(covering(360));
    }

    /** As far from the right edge of the window as the Pocket name is from the left one. */
    function expectButtonAtUpperRight({ right, top }: { right: number; top: number }) {
      expect(right).toBe(360 - 12);
      expect(top).toBeLessThan(68);
    }

    it("is hidden, out of reach, and leaves the page the full width", async () => {
      const { page, button: narrowButton, isExpanded } = await waitForBar(hiddenIn(360));

      expect(page).toEqual({ left: 0, width: 360 });
      expectButtonAtUpperRight(narrowButton);
      expect(isExpanded).toBe("false");
      expect(await isInReach(PAGE_BUTTON)).toEqual(OUT_OF_REACH);
      await expect(tooltip()).not.toBeExisting();
    });

    it("covers the whole window, and the page behind it cannot be used", async () => {
      const { page, button: narrowButton, isExpanded, ...bar } = await openBar();

      expect(page).toEqual({ left: 0, width: 360 });
      expect(bar).toMatchObject({ fillsHeight: true, holdsNameAndButton: true });
      expectButtonAtUpperRight(narrowButton);
      expect(isExpanded).toBe("true");
      expect(await isInReach(PAGE_BUTTON)).toEqual(IN_REACH);
      expect(await isInReach(BAR_BUTTON)).toEqual(IN_REACH);
      expect(await isInReach(POCKET_NAME)).toEqual(IN_REACH);
      expect((await isInReach("main")).canHaveFocus).toBe(false);
    });

    it("closes with its button", async () => {
      await barButton().click();

      await waitForBar(hiddenIn(360));
    });

    it("closes with Escape, and moves focus from inside it to its button", async () => {
      await openBar();
      await tabTo("Income/Expense");
      await pressEscape();

      await waitForBar(hiddenIn(360));
      await expect(barButton()).toBeFocused();
    });

    it("stays open when an empty part of it is pressed", async () => {
      await openBar();
      await browser.action("pointer").move({ x: 300, y: 400 }).down().up().perform();

      await waitForBar(covering(360));
      await barButton().click();
      await waitForBar(hiddenIn(360));
    });

    it("closes when the open page is chosen, which stays as it is", async () => {
      await openBar();
      await pocketName().click();

      await waitForBar(hiddenIn(360));
      await expect($("h1")).toHaveText("Home");
    });

    it("closes when another page is chosen, which takes two actions", async () => {
      await barButton().click();
      await pageButton().click();

      await waitForBar(hiddenIn(360));
      await expect($("h1")).toHaveText("Income/Expense");
      await expect($("main")).toBeFocused();
    });
  });

  describe("when the window is resized across 768 pixels", () => {
    before(async () => {
      await startWithoutEntries();
      await setWindowSize(768, 640);
    });

    it("moves focus to its button when it disappears", async () => {
      await waitForBar(FULL);
      await tabTo("Income/Expense");

      await setWindowSize(767, 640);

      await waitForBar(hiddenIn(767));
      await expect(barButton()).toBeFocused();
    });

    it("returns as it was left in a wide window, on the same page", async () => {
      await setWindowSize(768, 640);
      await waitForBar(FULL);
      await barButton().click();
      await waitForBar(STRIP);
      await openIncomeExpense();

      await setWindowSize(500, 640);
      await waitForBar(hiddenIn(500));
      await barButton().click();
      await waitForBar(covering(500));

      await setWindowSize(768, 640);
      await waitForBar(STRIP);
      await expect($("h1")).toHaveText("Income/Expense");

      await setWindowSize(500, 640);
      await waitForBar(hiddenIn(500));
    });
  });
});
