import { browser, expect } from "@wdio/globals";
import { startWithoutEntries } from "./support/app";
import {
  button,
  chooseOption,
  confirmation,
  dialog,
  dialogField,
  entryRow,
  field,
  logEntry,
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

    const scrollAreas = [document.documentElement, container, ...document.querySelectorAll("main")];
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
        // What is scrolled out of view only seems to be behind the confirmation
        const canMeet = item.closest("main") === other.closest("main");
        if (canMeet && !isNested && overlapWidth > 1 && overlapHeight > 1) {
          problems.push(`${describe(item)} overlaps ${describe(other)}`);
        }
      }
    });

    const main = document.querySelector("main")?.getBoundingClientRect();
    const status = document.querySelector('[role="status"]')?.getBoundingClientRect();
    if (main && status && status.height > 0 && main.bottom > status.top) {
      problems.push("The confirmation covers part of the page");
    }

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

/** How the balance, the new-entry form, and the entries are arranged. */
function readLayout() {
  return browser.execute(() => {
    const [balance, form, entries] = [
      '[aria-label="Total Balance"]',
      '[aria-labelledby="new-entry-heading"]',
      '[aria-label="Entries"]',
    ].map((selector) => document.querySelector(selector)?.getBoundingClientRect());
    if (!balance || !form || !entries) {
      throw new Error("The balance, the form, or the entries are missing");
    }
    if (form.top >= balance.bottom && entries.top >= form.bottom) {
      return "one column";
    }
    const isFormOnLeft = form.right <= balance.left && form.right <= entries.left;
    return isFormOnLeft && form.top === balance.top && entries.top >= balance.bottom
      ? "form beside balance and entries"
      : "unknown";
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
      expect(await readLayout()).toBe(
        width < 768 ? "one column" : "form beside balance and entries",
      );
    });

    it("fits error messages", async () => {
      await button("Save expense").click();
      await expect(field("Amount")).toBeFocused();

      expect(await findLayoutProblems()).toEqual([]);
    });

    it("fits the largest amount, a long word, and a confirmation", async () => {
      await logEntry({
        amount: "999999999.99",
        category: "Entertainment",
        note: `${LONG_WORD}\n${"A long note about dinner. ".repeat(12)}`,
      });
      await expect(confirmation()).toHaveText(/saved/);

      expect(await findLayoutProblems()).toEqual([]);
    });

    it("fits the edit dialog with errors, and the discard question", async () => {
      await entryRow(1).$("button=Edit").click();
      await dialogField("Amount").setValue("0");
      await chooseOption("Category", "Choose a category", dialogField);
      await dialogField("Time").clearValue();
      await dialog("Edit entry").$("button=Save changes").click();
      await expect(dialogField("Amount")).toBeFocused();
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
