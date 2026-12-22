import { $, $$, browser } from "@wdio/globals";
import { Key } from "webdriverio";

/** Finds a field of the new-entry form by its visible label. */
export function field(label: string) {
  return findField("//main", label);
}

/** Finds a field of the open edit dialog by its visible label. */
export function dialogField(label: string) {
  return findField("//dialog[@open]", label);
}

function findField(container: string, label: string) {
  return $(
    `${container}//*[@id = //label[starts-with(normalize-space(.), "${label}")]/@for]`,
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

export function totalBalance() {
  return $('section[aria-label="Total Balance"]');
}

export function entryRows() {
  return $$('section[aria-label="Entries"] li');
}

/** Finds a listed entry, counting from 1 for the newest. */
export function entryRow(position: number) {
  return $(`section[aria-label="Entries"] li:nth-child(${position})`);
}

/** Chooses an option as a user would. The embedded driver can click an option, but not choose it. */
export async function chooseOption(label: string, optionText: string, find = field) {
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
    (await find(label).getElement()) as unknown as HTMLSelectElement,
    optionText,
  );
}

interface EntryValues {
  type?: "Expense" | "Income";
  amount: string;
  category: string;
  note?: string;
}

export async function chooseType(type: "Expense" | "Income") {
  await $(`label=${type}`).click();
}

/** Fills in the new-entry form and saves it. */
export async function logEntry({ type = "Expense", amount, category, note }: EntryValues) {
  await chooseType(type);
  await field("Amount").setValue(amount);
  await chooseOption("Category", category);
  if (note !== undefined) {
    await field("Note").setValue(note);
  }
  await button(`Save ${type.toLowerCase()}`).click();
}
