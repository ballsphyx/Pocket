import { $, $$, browser, expect } from "@wdio/globals";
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

/** A page's button in the navigation bar. */
export function pageButton(page: "Home" | "Income/Expense" | "Accounts" = "Income/Expense") {
  return $(`//nav//button[contains(normalize-space(.), "${page}")]`);
}

/** The Pocket name in the header. */
export function pocketName() {
  return $('//header//button[contains(normalize-space(.), "Pocket")]');
}

/** The button that collapses and expands the navigation bar. */
export function barButton() {
  return $('header button[aria-label="Navigation bar"]');
}

/** Waits until the navigation bar, what is in it, and the page beside it have finished moving. */
export async function waitUntilBarStops() {
  await browser.waitUntil(
    () => browser.execute(() => document.getAnimations().length === 0),
    { interval: 20, timeoutMsg: "The navigation bar never stopped moving" },
  );
}

/** Chooses a page as a user would, which in a narrow window means opening the bar first. */
async function choosePage(page: "Income/Expense" | "Accounts") {
  if (await browser.execute(() => document.querySelector("nav")?.inert)) {
    await barButton().click();
  }
  await pageButton(page).click();
}

export async function openIncomeExpense() {
  await choosePage("Income/Expense");
  await $('section[aria-label="Entries"]').waitForDisplayed();
}

export async function openAccounts() {
  await choosePage("Accounts");
  await accountsPanel().waitForDisplayed();
}

export function accountsPanel() {
  return $('section[aria-label="Accounts"]');
}

export function accountRows() {
  return $$('section[aria-label="Accounts"] li');
}

/** The accounts on the home page. */
export function accountCards() {
  return $$('main ul[aria-label="Accounts"] > li');
}

/** Finds an account on the home page, counting from 1 for the one added first. */
export function accountCard(position: number) {
  return $(`main ul[aria-label="Accounts"] > li:nth-child(${position})`);
}

/** Where elements are in the window, in pixels. */
export function measure(...selectors: string[]) {
  return browser.execute(
    (queries: string[]) =>
      queries.map((query) => {
        const element = document.querySelector(query);
        if (!element) {
          throw new Error(`There is no ${query}`);
        }
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      }),
    selectors,
  );
}

/** Finds a listed account, counting from 1 for the one added first. */
export function accountRow(position: number) {
  return $(`section[aria-label="Accounts"] li:nth-child(${position})`);
}

interface AccountValues {
  name: string;
  type: "Cash" | "E-wallet" | "Bank";
}

export async function openNewAccount() {
  await button("Add account").click();
  await dialog("New account").waitForDisplayed();
}

/** Opens the form for a new account, fills it in, saves it, and waits until the form is gone. */
export async function addAccount({ name, type }: AccountValues) {
  await openNewAccount();
  await field("Name").setValue(name);
  await dialog("New account").$(`label=${type}`).click();
  await button("Save account").click();
  await dialog("New account").waitForExist({ reverse: true });
}

/** Opens the form for a listed account, counting from 1 for the one added first. */
export async function openEditAccount(position: number) {
  await accountRow(position).$("button=Edit").click();
  await dialog("Edit account").waitForDisplayed();
}

/** Changes a listed account in its form, saves it, and waits until the form is gone. */
export async function editAccount(
  position: number,
  { name, balance }: { name?: string; balance?: string },
) {
  await openEditAccount(position);
  if (name !== undefined) {
    await field("Name").setValue(name);
  }
  if (balance !== undefined) {
    await field("Balance").setValue(balance);
  }
  await button("Save changes").click();
  await dialog("Edit account").waitForExist({ reverse: true });
}

export async function openHome() {
  await pocketName().click();
  await $('section[aria-label="Recently added"]').waitForDisplayed();
}

export function totalBalance() {
  return $('section[aria-label="Total Balance"]');
}

export function recentRows() {
  return $$('section[aria-label="Recently added"] li');
}

/** Finds an entry on the home page, counting from 1 for the one added last. */
export function recentRow(position: number) {
  return $(`section[aria-label="Recently added"] li:nth-child(${position})`);
}

export function tooltip() {
  return $('[role="tooltip"]');
}

/** Moves the pointer onto an element. The driver does not send the events that tell the page so. */
export async function pointAt(selector: string) {
  await sendPointerEvent("pointerover", selector);
}

export async function pointAwayFrom(selector: string) {
  await sendPointerEvent("pointerout", selector);
}

function sendPointerEvent(type: "pointerover" | "pointerout", selector: string) {
  return browser.execute(
    (eventType: string, query: string) => {
      const element = document.querySelector(query);
      if (!element) {
        throw new Error(`There is no ${query}`);
      }
      element.dispatchEvent(
        new PointerEvent(eventType, { bubbles: true, pointerId: 1, pointerType: "mouse" }),
      );
    },
    type,
    selector,
  );
}

/** Whether a user could press an element, and move focus to it. */
export function isInReach(selector: string) {
  return browser.execute((query: string) => {
    const element = document.querySelector<HTMLElement>(query);
    if (!element) {
      throw new Error(`There is no ${query}`);
    }
    const { left, top, width, height } = element.getBoundingClientRect();
    const onTop = document.elementFromPoint(left + width / 2, top + height / 2);
    const focusedBefore = document.activeElement;
    element.focus({ preventScroll: true });
    const canHaveFocus = document.activeElement === element;
    if (focusedBefore instanceof HTMLElement) {
      focusedBefore.focus({ preventScroll: true });
    }
    return { canBePressed: element.contains(onTop), canHaveFocus };
  }, selector);
}

/** The name `readFocus` gives when no element has focus, such as after the last one. */
const NOTHING = "nothing";

/** What has focus, by the name a screen reader would use, and whether that shows. */
export function readFocus() {
  return browser.execute((nothing: string) => {
    const control = document.activeElement as HTMLInputElement;
    if (!control || control === (document.body as HTMLElement)) {
      return { name: nothing, isVisible: false };
    }
    const label = control.labels?.[0];
    const outlined = control.type === "radio" && label ? label : control;
    const heading = document.getElementById(control.getAttribute("aria-labelledby") ?? "");
    return {
      name: (
        heading?.textContent ??
        control.getAttribute("aria-label") ??
        label?.textContent ??
        control.textContent
      ).trim(),
      isVisible: getComputedStyle(outlined).outlineStyle !== "none",
    };
  }, NOTHING);
}

/** Whether all of what has focus is on screen, together with its outline. */
export function isFocusFullyVisible() {
  return browser.execute(() => {
    const element = document.activeElement as HTMLElement;
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(element);
    const reach = Math.max(
      0,
      Number.parseFloat(outlineWidth) + Number.parseFloat(outlineOffset),
    );
    const { left, right, top, bottom } = element.getBoundingClientRect();
    let isInside = outlineStyle !== "none";
    for (let around = element.parentElement; around; around = around.parentElement) {
      if (getComputedStyle(around).overflowY !== "visible") {
        const box = around.getBoundingClientRect();
        isInside &&=
          left - reach >= box.left &&
          right + reach <= box.right &&
          // Positions between two pixels are rounded
          top - reach >= box.top - 1 &&
          bottom + reach <= box.bottom + 1;
      }
    }
    return isInside;
  });
}

/** Presses Tab until something has focus, checking that focus can always be seen on the way. */
export async function tabTo(name: string) {
  for (let presses = 0; presses < 40; presses += 1) {
    await browser.keys(Key.Tab);
    const focus = await readFocus();
    expect(focus).toEqual({ name: focus.name, isVisible: focus.name !== NOTHING });
    if (focus.name.startsWith(name)) {
      return;
    }
  }
  throw new Error(`Tab never reached ${name}`);
}

/** Resizes the window, and waits until the page has adapted to it. */
export async function setWindowSize(width: number, height: number) {
  await browser.setWindowSize(width, height);
  let found = "";
  try {
    await browser.waitUntil(async () => {
      const size = await browser.execute(() => {
        const page = document.querySelector("main");
        return {
          width: window.innerWidth,
          height: window.innerHeight,
          // The page only leaves space for a bar that is beside it
          isBarOverPage: page !== null && getComputedStyle(page).marginRight === "0px",
        };
      });
      found = JSON.stringify(size);
      return (
        size.width === width && size.height === height && size.isBarOverPage === width < 768
      );
    });
  } catch (cause) {
    throw new Error(`The window did not become ${width} by ${height} pixels: ${found}`, { cause });
  }
}

export function entryRows() {
  return $$('section[aria-label="Entries"] li');
}

/** Finds a listed entry, counting from 1 for the newest. */
export function entryRow(position: number) {
  return $(`section[aria-label="Entries"] li:nth-child(${position})`);
}

/**
 * Chooses an option as a user would. The embedded driver can click an option, but not choose it. An
 * account is found by its name alone, without its balance.
 */
export async function chooseOption(label: string, optionText: string) {
  await browser.execute(
    (select: HTMLSelectElement, text: string) => {
      const option = [...select.options].find(
        (candidate) => candidate.text === text || candidate.text.startsWith(`${text} (`),
      );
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
  /** Not needed when there is only one, which the form chooses by itself. */
  account?: string;
  note?: string;
  date?: string;
  time?: string;
}

export async function chooseType(type: "Expense" | "Income" | "Transfer") {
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

interface TransferValues {
  amount: string;
  from: string;
  to: string;
  note?: string;
  date?: string;
  time?: string;
}

/** Opens the form, logs a transfer, and waits until the form is gone. */
export async function logTransfer({ amount, from, to, note, date, time }: TransferValues) {
  await openNewEntry();
  await chooseType("Transfer");
  await field("Amount").setValue(amount);
  await chooseOption("From", from);
  await chooseOption("To", to);
  if (note !== undefined) {
    await field("Note").setValue(note);
  }
  if (date !== undefined && time !== undefined) {
    await field("Date").setValue(date);
    await field("Time").setValue(time);
  }
  await button("Save transfer").click();
  await dialog("New entry").waitForExist({ reverse: true });
}

/** Fills in the open form. */
export async function fillInEntry({
  type = "Expense",
  amount,
  category,
  account,
  note,
  date,
  time,
}: EntryValues) {
  await chooseType(type);
  await field("Amount").setValue(amount);
  await chooseOption("Category", category);
  if (account !== undefined) {
    await chooseOption("Account", account);
  }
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
