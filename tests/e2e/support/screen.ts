import { $, $$, browser } from "@wdio/globals";
import { Key } from "webdriverio";

/** Finds a field of the open form by its visible label. */
export function field(label: string) {
  return $(
    `//dialog[@open]//*[@id = //label[starts-with(normalize-space(.), "${label}")]/@for]`,
  );
}

export function dialog(title: string) {
  return $(`//dialog[@open][.//h2[normalize-space(.) = "${title}"]]`);
}

export async function pressEscape() {
  await browser.keys(Key.Escape);
}

export function button(name: string) {
  return $(`button=${name}`);
}

export function confirmation() {
  return $('[role="status"]');
}

export function entryRows() {
  return $$('section[aria-label="Entries"] li');
}

/** Finds a listed entry, counting from 1 for the newest. */
export function entryRow(position: number) {
  return $(`section[aria-label="Entries"] li:nth-child(${position})`);
}

/** Chooses an option as a user would. The embedded driver can click an option, but not choose it. */
export async function chooseOption(label: string, optionText: string) {
  await browser.execute(
    (select: HTMLSelectElement, text: string) => {
      const option = [...select.options].find((candidate) => candidate.text === text);
      if (!option) {
        throw new Error(`There is no option named ${text}`);
      }
      select.focus();
      option.selected = true;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    },
    (await field(label).getElement()) as unknown as HTMLSelectElement,
    optionText,
  );
}

interface EntryValues {
  type?: "Expense" | "Income";
  amount: string;
  category: string;
  note?: string;
  date?: string;
  time?: string;
}

export async function chooseType(type: "Expense" | "Income") {
  await $(`label=${type}`).click();
}

export async function openNewEntry() {
  await button("Log").click();
  await dialog("New entry").waitForDisplayed();
}

/** Opens the form for a new entry, fills it in, saves it, and waits until the form is gone. */
export async function logEntry(values: EntryValues) {
  await openNewEntry();
  await fillInEntry(values);
  await button(`Save ${(values.type ?? "Expense").toLowerCase()}`).click();
  await dialog("New entry").waitForExist({ reverse: true });
}

/** Fills in the open form. */
export async function fillInEntry({
  type = "Expense",
  amount,
  category,
  note,
  date,
  time,
}: EntryValues) {
  await chooseType(type);
  await field("Amount").setValue(amount);
  await chooseOption("Category", category);
  if (note !== undefined) {
    await field("Note").setValue(note);
  }
  if (date !== undefined) {
    await field("Date").setValue(date);
  }
  if (time !== undefined) {
    await field("Time").setValue(time);
  }
}
