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
export function pageButton(
  page: "Home" | "Income/Expense" | "Accounts" | "Budget" | "Loans" = "Income/Expense",
) {
  return $(`//nav//button[contains(normalize-space(.), "${page}")]`);
}

export const SAKURA_TOGGLE = 'nav button[role="switch"]';
/** The only button in the bar with a description. Its name changes with the mode. */
export const MODE_TOGGLE = "nav button[aria-describedby]:not([role])";

/** The toggle at the bottom of the navigation bar. */
export function sakuraToggle() {
  return $(SAKURA_TOGGLE);
}

/** The one above it. */
export function modeToggle() {
  return $(MODE_TOGGLE);
}

export interface Look {
  mode: "dark" | "light";
  theme: "standard" | "sakura";
}

export const LOOKS: Look[] = [
  { mode: "dark", theme: "standard" },
  { mode: "dark", theme: "sakura" },
  { mode: "light", theme: "standard" },
  { mode: "light", theme: "sakura" },
];

/** The look that the page is marked with. */
export function readLook(): Promise<Look> {
  return browser.execute(() => {
    const { mode, theme } = document.documentElement.dataset;
    return { mode, theme } as Look;
  });
}

/** Chooses a look with the toggles, as a user would. */
export async function chooseLook({ mode, theme }: Look) {
  const look = await readLook();
  if (look.mode !== mode) {
    await modeToggle().click();
  }
  if (look.theme !== theme) {
    await sakuraToggle().click();
  }
  await expectLook({ mode, theme });
}

/** Checks the page and both toggles, in any form of the bar. */
export async function expectLook({ mode, theme }: Look) {
  expect(await readLook()).toEqual({ mode, theme });
  const names = await browser.execute(
    (first: string, second: string) => [first, second].map((query) => document.querySelector(query)?.textContent),
    MODE_TOGGLE,
    SAKURA_TOGGLE,
  );
  expect(names).toEqual([mode === "dark" ? "Dark Mode" : "Light Mode", "Sakura Mode"]);
  await expect(sakuraToggle()).toHaveAttribute("aria-checked", String(theme === "sakura"));
}

/** The theme that the page is marked with. */
export function readTheme() {
  return browser.execute(() => document.documentElement.dataset.theme);
}

/** Shows a look without choosing it, also while the toggles are out of reach. */
export function showLook(look: Look) {
  return browser.execute((marks: Look) => {
    Object.assign(document.documentElement.dataset, marks);
  }, look);
}

/** Every color of every element on screen, in order, with what is drawn before and after it. */
export function readColors(): Promise<string[]> {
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

/** Colors that only one of the looks has: its text, controls, borders, glass, and red. */
const ONLY_IN_LOOK = {
  "dark standard":
    /rgb\(250, 250, 250\)|rgb\(212, 212, 212\)|rgb\(188, 188, 188\)|rgb\(153, 153, 153\)|rgb\(28, 28, 28\)|rgb\(255, 160, 160\)|rgba\(255, 255, 255, 0?\.(03|04|07|1|14|28)\)/g,
  "dark sakura":
    /rgb\(255, 138, 200\)|rgb\(242, 111, 180\)|rgb\(255, 245, 250\)|rgb\(217, 179, 200\)|rgb\(192, 138, 168\)|rgb\(33, 22, 28\)|rgb\(255, 144, 112\)|rgba\(255, 150, 200, 0?\.\d+\)/g,
  "light standard":
    /rgb\(23, 23, 23\)|rgb\(64, 64, 64\)|rgb\(74, 74, 74\)|rgb\(115, 115, 115\)|rgb\(176, 25, 25\)|rgba\(0, 0, 0, 0?\.(04|05|07|1|12|14|18)\)/g,
  "light sakura":
    /rgb\(179, 18, 125\)|rgb\(146, 13, 102\)|rgb\(36, 16, 27\)|rgb\(100, 58, 80\)|rgb\(160, 79, 132\)|rgb\(255, 247, 251\)|rgb\(184, 29, 0\)|rgba\(200, 20, 120, 0?\.\d+\)|rgba\(90, 10, 50, 0?\.\d+\)/g,
};

/** Colors that both themes have, but only in one of the modes: the background, green, and what covers other things. */
const ONLY_IN_MODE = {
  dark: /rgb\(10, 10, 10\)|rgb\(74, 222, 128\)|rgba\(10, 10, 10, 0?\.\d+\)|rgba\(0, 0, 0, 0?\.[67]\)/g,
  light: /rgb\(247, 247, 247\)|rgb\(22, 101, 52\)|rgba\(255, 255, 255, 0?\.(55|7|8|85|88)\)/g,
};

/** Fails when anything on screen has a color of another look, or nothing has one of this look. */
export async function expectOnlyColorsOf({ mode, theme }: Look) {
  const colors = (await readColors()).join(" ");
  expect(await readLook()).toEqual({ mode, theme });
  const name = `${mode} ${theme}` as const;
  const others = LOOKS.map((look) => `${look.mode} ${look.theme}` as const).filter((other) => other !== name);
  const wrong = [...others.map((other) => ONLY_IN_LOOK[other]), ONLY_IN_MODE[mode === "dark" ? "light" : "dark"]];
  expect([...new Set(wrong.flatMap((pattern) => colors.match(pattern) ?? []))]).toEqual([]);
  expect(new Set(colors.match(ONLY_IN_LOOK[name])).size).toBeGreaterThan(3);
  expect(new Set(colors.match(ONLY_IN_MODE[mode])).size).toBeGreaterThan(0);
}

/** The color of the text that an element shows. */
export async function readTextColor(element: ReturnType<typeof $>) {
  const { value } = await element.getCSSProperty("color");
  return value?.replace(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*1\)$/, "rgb($1, $2, $3)").replace(/,\s*/g, ", ");
}

/** What is wrong with the budgets on the budget page is red. */
export function readBudgetReds() {
  return browser.execute(() =>
    [...document.querySelectorAll('section[aria-label="Budgets"] .text-danger')].map(
      (element) => getComputedStyle(element).color,
    ),
  );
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
async function choosePage(page: "Income/Expense" | "Accounts" | "Budget" | "Loans") {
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

export async function openBudgets() {
  await choosePage("Budget");
  await budgetsPanel().waitForDisplayed();
}

/** The budget on the home page. */
export function budgetOverview() {
  return $('section[aria-label="Budget"]');
}

export function budgetsPanel() {
  return $('section[aria-label="Budgets"]');
}

/** Finds a listed budget by its name. */
export function budgetRow(name: string) {
  return $(`//section[@aria-label="Budgets"]//li[.//h3[normalize-space(.) = "${name}"]]`);
}

/** The names of the listed budgets, in order. */
export function listBudgets() {
  return browser.execute(() =>
    [...document.querySelectorAll('section[aria-label="Budgets"] h3')].map(
      ({ textContent }) => textContent,
    ),
  );
}

interface PlannedExpenseValues {
  category: string;
  amount: string;
}

export interface BudgetValues {
  name?: string;
  /** Without a preset or dates, a new budget is for a month from today. Dates are entered as a custom range. */
  preset?: "1 week" | "Half a month" | "1 month" | "1 year";
  startDate?: string;
  endDate?: string;
  expectedIncome?: string;
  /** From the first row on. Rows are added when there are too few. */
  planned?: PlannedExpenseValues[];
}

export async function openNewBudget() {
  await button("Add budget").click();
  await dialog("New budget").waitForDisplayed();
}

/** Finds a planned expense in the open form, counting from 1. */
export function plannedExpense(number: number) {
  return $(
    `//dialog[@open]//fieldset[legend[normalize-space(.) = "Planned expense ${number}"]]`,
  );
}

/** What each planned expense in the open form shows, such as "Food: 6,000.00". */
export function listPlannedExpenses() {
  return browser.execute(() =>
    [...document.querySelectorAll("dialog[open] fieldset fieldset")].map((row) => {
      const category = row.querySelector("select")?.selectedOptions[0]?.textContent;
      const amount = row.querySelector("input")?.value;
      return amount ? `${category}: ${amount}` : category;
    }),
  );
}

/** Fills in the open form. */
export async function fillInBudget({
  name,
  preset,
  startDate,
  endDate,
  expectedIncome,
  planned = [],
}: BudgetValues) {
  if (name !== undefined) {
    await field("Name").setValue(name);
  }
  if (preset !== undefined) {
    await chooseOption("Date range", preset);
  }
  if (startDate !== undefined || endDate !== undefined) {
    await chooseOption("Date range", "Custom range");
  }
  if (startDate !== undefined) {
    await field("Start date").setValue(startDate);
  }
  if (endDate !== undefined) {
    await field("End date").setValue(endDate);
  }
  if (expectedIncome !== undefined) {
    await field("Expected income").setValue(expectedIncome);
  }
  for (const [index, { category, amount }] of planned.entries()) {
    const row = plannedExpense(index + 1);
    if (!(await row.isExisting())) {
      await button("Add category").click();
    }
    await selectOption(row.$("select"), category);
    await row.$("input").setValue(amount);
  }
}

/** Opens the form for a new budget, fills it in, saves it, and waits until the form is gone. */
export async function addBudget(values: BudgetValues) {
  await openNewBudget();
  await fillInBudget(values);
  await button("Save budget").click();
  await dialog("New budget").waitForExist({ reverse: true });
}

export async function openLoans() {
  await choosePage("Loans");
  await loansPanel().waitForDisplayed();
}

export function loansPanel() {
  return $('section[aria-label="Loans"]');
}

/** Finds a listed loan by its name. */
export function loanRow(name: string) {
  return $(`//section[@aria-label="Loans"]//li[.//h3[normalize-space(.) = "${name}"]]`);
}

/** The names of the listed loans, in order. */
export function listLoans() {
  return browser.execute(() =>
    [...document.querySelectorAll('section[aria-label="Loans"] li h3')].map(
      ({ textContent }) => textContent,
    ),
  );
}

/** The details of the open loan. */
export function loanDetails(name: string) {
  return $(`section[aria-label="${name}"]`);
}

/** Presses a listed loan on its text, and waits for its details. */
export async function openLoan(name: string) {
  const text = loanRow(name).$("p*=·");
  await text.scrollIntoView();
  // The driver would press the text itself, and not what a user hits there
  await browser.execute((element: HTMLElement) => {
    const { left, top, height } = element.getBoundingClientRect();
    const onTop = document.elementFromPoint(left + 1, top + height / 2);
    (onTop as HTMLElement | null)?.click();
  }, (await text.getElement()) as unknown as HTMLElement);
  await loanDetails(name).waitForDisplayed();
}

/** The rows of the due dates that are shown, such as "4 Apr 15, 2027 ₱1,500.00 Unpaid". */
export function listDueDates() {
  return browser.execute(() =>
    [...document.querySelectorAll('table[aria-label="Payments"] tbody tr')].map((row) =>
      [...row.children].map(({ textContent }) => textContent).join(" "),
    ),
  );
}

/** What is in the history of the open loan, latest first. */
export function historyRows() {
  return $$('ul[aria-label="History"] > li');
}

/** Opens the form of a listed loan. */
export async function openEditLoan(name: string) {
  await loanRow(name).$('button[aria-label^="Edit "]').click();
  await dialog("Edit loan").waitForDisplayed();
}

/** Deletes a listed loan after the question, and waits until that is gone. */
export async function deleteLoan(name: string) {
  await loanRow(name).$('button[aria-label^="Delete "]').click();
  await button("Delete loan").click();
  await dialog("Delete this loan?").waitForExist({ reverse: true });
}

/** Deletes the payment of the open loan that was recorded last, and waits until the question is gone. */
export async function deleteLastPayment() {
  await historyRows()[0]?.$('button[aria-label^="Delete "]').click();
  await button("Delete payment").click();
  await dialog("Delete this payment?").waitForExist({ reverse: true });
}

/** The button in a notification that opens a loan. */
export function openLoanButton(name: string) {
  return $(`button[aria-label="Open loan ${name}"]`);
}

interface InstallmentValues {
  kind: "installment";
  name?: string;
  bill?: string;
  totalPayments?: string;
  alreadyMade?: string;
  nextDueDate?: string;
  interval?: "Daily" | "Weekly" | "Monthly" | "Yearly";
}

interface PersonalValues {
  kind: "borrowed" | "lent";
  amount?: string;
  name?: string;
  account?: string;
  date?: string;
  /** Turns scheduled payments on. */
  schedule?: { payments: string; interval?: InstallmentValues["interval"] };
}

export async function openNewLoan() {
  await button("Add loan").click();
  await dialog("New loan").waitForDisplayed();
}

export function scheduleSwitch() {
  return $('//dialog[@open]//button[@role="switch"]');
}

/** Fills in the open form. */
export async function fillInLoan(values: InstallmentValues | PersonalValues) {
  if (values.kind === "installment") {
    await $("label=Installment loan").click();
    await fillInFields([
      ["Store or lender", values.name],
      ["Bill", values.bill],
      ["Total payments", values.totalPayments],
      ["Payments already made", values.alreadyMade],
      ["Next payment due", values.nextDueDate],
    ]);
    if (values.interval !== undefined) {
      await chooseOption("Interval", values.interval);
    }
    return;
  }
  const isLent = values.kind === "lent";
  await $("label=Personal loan").click();
  await $(`label=${isLent ? "I lent" : "I borrowed"}`).click();
  await fillInFields([
    ["Amount", values.amount],
    [isLent ? "Who to" : "Who from", values.name],
    [isLent ? "Date lent" : "Date borrowed", values.date],
  ]);
  if (values.account !== undefined) {
    await chooseOption(isLent ? "From what account" : "To what account", values.account);
  }
  if (values.schedule !== undefined) {
    await scheduleSwitch().click();
    await fillInFields([["Number of payments", values.schedule.payments]]);
    if (values.schedule.interval !== undefined) {
      await chooseOption("How often", values.schedule.interval);
    }
  }
}

async function fillInFields(texts: [label: string, value: string | undefined][]) {
  for (const [label, value] of texts) {
    if (value !== undefined) {
      await field(label).setValue(value);
    }
  }
}

/** Opens the form for a new loan, fills it in, saves it, and waits until the form is gone. */
export async function addLoan(values: InstallmentValues | PersonalValues) {
  await openNewLoan();
  await fillInLoan(values);
  await button("Save loan").click();
  await dialog("New loan").waitForExist({ reverse: true });
}

interface PaymentValues {
  /** Only for a loan without scheduled payments. */
  amount?: string;
  account?: string;
  date?: string;
}

/** Opens the form for a payment of a listed loan. A loan that the user lent has other words for it. */
export async function openPayment(name: string, title = "Record payment") {
  await loanRow(name).$(`button=${title}`).click();
  await dialog(title).waitForDisplayed();
}

/** Fills in the open form. */
export async function fillInPayment({ amount, account, date }: PaymentValues, isLent = false) {
  await fillInFields([
    ["Amount", amount],
    [isLent ? "Date received" : "Date paid", date],
  ]);
  if (account !== undefined) {
    await chooseOption(isLent ? "To what account" : "From what account", account);
  }
}

/** Records a payment of a listed loan, and waits until the form is gone. */
export async function payLoan(name: string, values: PaymentValues = {}) {
  await openPayment(name);
  await fillInPayment(values);
  await button("Save payment").click();
  await dialog("Record payment").waitForExist({ reverse: true });
}

/** Records what was paid back of a listed loan that the user lent, and waits until the form is gone. */
export async function receiveMoney(name: string, values: PaymentValues) {
  await openPayment(name, "Record money received");
  await fillInPayment(values, true);
  await button("Save payment").click();
  await dialog("Record money received").waitForExist({ reverse: true });
}

/** The day that is this many days after today, or before it, as `YYYY-MM-DD`. */
export function dayFromToday(days: number): string {
  const day = new Date();
  // Noon, so that a changed clock cannot lead to another day
  day.setHours(12, 0, 0, 0);
  day.setDate(day.getDate() + days);
  return writeDay(day);
}

export function writeDay(day: Date): string {
  const parts = [day.getFullYear(), day.getMonth() + 1, day.getDate()];
  return parts.map((part) => String(part).padStart(2, "0")).join("-");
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
  await accountRow(position).$('button[aria-label^="Edit "]').click();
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
export function chooseOption(label: string, optionText: string) {
  return selectOption(field(label), optionText);
}

async function selectOption(select: ReturnType<typeof field>, optionText: string) {
  await browser.execute(
    (element: HTMLSelectElement, text: string) => {
      const option = [...element.options].find(
        (candidate) => candidate.text === text || candidate.text.startsWith(`${text} (`),
      );
      if (!option) {
        throw new Error(`There is no option named ${text}`);
      }
      element.focus();
      option.selected = true;
      element.dispatchEvent(new Event("change", { bubbles: true }));
    },
    (await select.getElement()) as unknown as HTMLSelectElement,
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
