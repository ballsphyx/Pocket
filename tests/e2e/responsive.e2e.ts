import { browser, expect } from "@wdio/globals";
import { startWithoutEntries } from "./support/app";
import {
  button,
  chooseOption,
  confirmation,
  dialog,
  entryRow,
  field,
  logEntry,
  openNewEntry,
  pressEscape,
} from "./support/screen";

const LONG_WORD = "Pinakanakakapagpabagabag".repeat(5);

/**
 * Lists everything that cannot be read or reached: sideways scrolling, text that is cut off or
 * outside the window, controls that overlap, and controls covered by something else.
 */
function findLayoutProblems() {
  return browser.execute(() => {
    const problems: string[] = [];
    const container = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
    const describe = (element: Element) =>
      `<${element.localName}> "${(element.getAttribute("aria-label") ?? element.textContent ?? "").slice(0, 40)}"`;

    const items = [
      ...container.querySelectorAll("h1, h2, p, legend, label, input, select, textarea, button"),
    ].filter((element) => {
      const { width, height } = element.getBoundingClientRect();
      // Text and controls for screen readers only are 1 pixel in size
      return width > 1 && height > 1;
    });

    const canScroll = (element: Element) =>
      ["auto", "scroll"].includes(getComputedStyle(element).overflowY);
    const findScrollArea = (element: Element): Element | null =>
      canScroll(element) || !element.parentElement
        ? element
        : findScrollArea(element.parentElement);

    const scrollAreas = [
      document.documentElement,
      container,
      ...[...container.querySelectorAll("*")].filter(canScroll),
    ];
    for (const element of [...scrollAreas, ...items]) {
      if (element.scrollWidth > element.clientWidth + 1 && element.clientWidth > 0) {
        problems.push(`${describe(element)} is wider than its space`);
      }
    }

    const { left: containerLeft, right: containerRight } = container.getBoundingClientRect();
    items.forEach((item, index) => {
      const box = item.getBoundingClientRect();
      if (box.left < containerLeft - 1 || box.right > containerRight + 1) {
        problems.push(`${describe(item)} sticks out sideways`);
      }
      for (const other of items.slice(index + 1)) {
        const otherBox = other.getBoundingClientRect();
        const overlapWidth =
          Math.min(box.right, otherBox.right) - Math.max(box.left, otherBox.left);
        const overlapHeight =
          Math.min(box.bottom, otherBox.bottom) - Math.max(box.top, otherBox.top);
        const isNested = item.contains(other) || other.contains(item);
        // What is scrolled out of view only seems to be behind what is around the scrolling area
        // A notification floats over the page on purpose
        const canMeet =
          findScrollArea(item) === findScrollArea(other) &&
          !item.closest('[role="status"]') &&
          !other.closest('[role="status"]');
        if (canMeet && !isNested && overlapWidth > 1 && overlapHeight > 1) {
          problems.push(`${describe(item)} overlaps ${describe(other)}`);
        }
      }
    });

    for (const control of items.filter((item) => item.matches("input, select, textarea, button"))) {
      control.scrollIntoView({ block: "center" });
      const { left, top, width, height } = control.getBoundingClientRect();
      const onTop = document.elementFromPoint(left + width / 2, top + height / 2);
      if (!onTop || !(control.contains(onTop) || onTop.contains(control))) {
        problems.push(`${describe(control)} cannot be reached`);
      }
    }
    return problems;
  });
}

/** Whether the list takes up all of the page below the header, which has the same margins. */
function readPageLayout() {
  return browser.execute(() => {
    const [main, header, entries] = ["main", "header", '[aria-label="Entries"]'].map((selector) =>
      document.querySelector(selector),
    );
    if (!main || !header || !entries) {
      throw new Error("The page, the header, or the entries are missing");
    }
    const { paddingLeft, paddingBottom } = getComputedStyle(main);
    const page = main.getBoundingClientRect();
    const list = entries.getBoundingClientRect();
    return {
      isBelowHeader: list.top >= header.getBoundingClientRect().bottom,
      fillsWidth: Math.abs(page.width - 2 * Number.parseFloat(paddingLeft) - list.width) <= 1,
      reachesBottom: Math.abs(page.bottom - Number.parseFloat(paddingBottom) - list.bottom) <= 1,
    };
  });
}

/** How far the middle of the open dialog is from the middle of the window, in pixels. */
function measureDistanceFromCenter() {
  return browser.execute(() => {
    const dialog = document.querySelector("dialog[open]");
    if (!dialog) {
      throw new Error("There is no open dialog");
    }
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return Math.max(
      Math.abs((left + right) / 2 - window.innerWidth / 2),
      Math.abs((top + bottom) / 2 - window.innerHeight / 2),
    );
  });
}

for (const width of [360, 768]) {
  describe(`In a window ${width} pixels wide`, () => {
    before(async () => {
      await startWithoutEntries();
      await browser.setWindowSize(width, 640);
      await browser.waitUntil(
        async () => (await browser.execute(() => window.innerWidth)) === width,
        { timeoutMsg: `The window did not become ${width} pixels wide` },
      );
    });

    it("fits the empty screen", async () => {
      expect(await findLayoutProblems()).toEqual([]);
      expect(await readPageLayout()).toEqual({
        isBelowHeader: true,
        fillsWidth: true,
        reachesBottom: true,
      });
    });

    it("fits the form for a new entry in the middle, with its error messages", async () => {
      await openNewEntry();
      expect(await findLayoutProblems()).toEqual([]);
      expect(await measureDistanceFromCenter()).toBeLessThanOrEqual(1);

      await button("Save expense").click();
      await expect(field("Amount")).toBeFocused();

      expect(await findLayoutProblems()).toEqual([]);
    });

    it("fits the largest amount, a long word, and a confirmation", async () => {
      await pressEscape();
      await dialog("New entry").waitForExist({ reverse: true });
      await logEntry({
        amount: "999999999.99",
        category: "Entertainment",
        note: `${LONG_WORD}\n${"A long note about dinner. ".repeat(12)}`,
      });
      await expect(confirmation()).toHaveText(/Successfully logged/);

      expect(await findLayoutProblems()).toEqual([]);
    });

    it("fits the edit dialog with errors, and the discard question", async () => {
      await entryRow(1).$("button=Edit").click();
      await field("Amount").setValue("0");
      await chooseOption("Category", "Choose a category");
      await field("Time").clearValue();
      await dialog("Edit entry").$("button=Save changes").click();
      await expect(field("Amount")).toBeFocused();
      expect(await findLayoutProblems()).toEqual([]);

      await pressEscape();
      await expect(dialog("Discard your changes?")).toBeDisplayed();
      expect(await findLayoutProblems()).toEqual([]);
      await dialog("Discard your changes?").$("button=Discard changes").click();
    });

    it("fits the delete question", async () => {
      await entryRow(1).$("button=Delete").click();
      await expect(dialog("Delete this entry?")).toBeDisplayed();

      expect(await findLayoutProblems()).toEqual([]);
    });
  });
}
