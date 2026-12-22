import { $, browser, expect } from "@wdio/globals";
import axe from "axe-core";
import { Key } from "webdriverio";
import { startWithoutEntries } from "./support/app";
import {
  button,
  chooseOption,
  confirmation,
  dialog,
  entryRow,
  entryRows,
  field,
  logEntry,
  openNewEntry,
  pressEscape,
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

/** The control that has focus, by the name a screen reader would use, and whether that shows. */
function readFocus() {
  return browser.execute(() => {
    const control = document.activeElement as HTMLInputElement;
    const label = control.labels?.[0];
    const outlined = control.type === "radio" && label ? label : control;
    return {
      name: (control.getAttribute("aria-label") ?? label?.textContent ?? control.textContent).trim(),
      isVisible: getComputedStyle(outlined).outlineStyle !== "none",
    };
  });
}

/** Presses Tab until a control has focus, checking that focus can always be seen on the way. */
async function tabTo(name: string) {
  for (let presses = 0; presses < 40; presses += 1) {
    await browser.keys(Key.Tab);
    const focus = await readFocus();
    expect(focus).toEqual({ name: focus.name, isVisible: true });
    if (focus.name.startsWith(name)) {
      return;
    }
  }
  throw new Error(`Tab never reached ${name}`);
}

describe("Accessibility", () => {
  describe("WCAG 2.1 AA rules", () => {
    before(startWithoutEntries);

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
    before(startWithoutEntries);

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
