import { $, $$, browser, expect } from "@wdio/globals";
import {
  LONGEST_NAME,
  LONGEST_UNUSED_NAME,
  startWithExpenses,
  startWithLargestBalances,
  startWithoutAccounts,
  startWithoutEntries,
} from "./support/app";
import {
  accountCard,
  accountRow,
  barButton,
  budgetOverview,
  budgetRow,
  button,
  chooseOption,
  chooseType,
  confirmation,
  dialog,
  editAccount,
  entryRow,
  field,
  fillInBudget,
  isFocusFullyVisible,
  logEntry,
  logTransfer,
  openAccounts,
  openBudgets,
  openEditAccount,
  openHome,
  openIncomeExpense,
  openNewAccount,
  openNewBudget,
  openNewEntry,
  pointAt,
  pointAwayFrom,
  pressEscape,
  setWindowSize,
  waitUntilBarStops,
} from "./support/screen";

const LONG_WORD = "Pinakanakakapagpabagabag".repeat(5);

/**
 * Lists everything that cannot be read or reached: sideways scrolling, text that is cut off or
 * outside the window, controls that overlap, and controls covered by something else. Only the name of an account
 * or budget may be shortened, and it then has to end with "…".
 */
function findLayoutProblems() {
  return browser.execute(() => {
    const problems: string[] = [];
    const container = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
    const describe = (element: Element) =>
      `<${element.localName}> "${(element.getAttribute("aria-label") ?? element.textContent ?? "").slice(0, 40)}"`;

    const items = [
      ...container.querySelectorAll(
        "h1, h2, h3, p, legend, label, input, select, textarea, button, .break-all",
      ),
    ].filter((element) => {
      const { width, height } = element.getBoundingClientRect();
      // Text and controls for screen readers only are 1 pixel in size. What is inert is out of reach
      // on purpose: a hidden navigation bar, or the page behind an open one
      return width > 1 && height > 1 && !element.closest("[inert]");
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
      // Long text always scrolls inside a field of one line, and only there
      if (element.localName === "input") {
        continue;
      }
      const { textOverflow } = getComputedStyle(element);
      if (textOverflow === "ellipsis") {
        if (element.localName !== "select" && element.textContent?.includes("₱")) {
          problems.push(`${describe(element)} can be shortened`);
        }
        continue;
      }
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

/** Whether the list takes up all of the page, without touching the navigation. */
function readPageLayout() {
  return browser.execute(() => {
    const [main, header, bar, entries] = ["main", "header", "nav", '[aria-label="Entries"]'].map(
      (selector) => document.querySelector(selector),
    );
    if (!main || !header || !bar || !entries) {
      throw new Error("The page, the header, the bar, or the entries are missing");
    }
    const { paddingLeft, paddingBottom } = getComputedStyle(main);
    const page = main.getBoundingClientRect();
    const list = entries.getBoundingClientRect();
    return {
      isClearOfNavigation:
        list.left >= bar.getBoundingClientRect().right &&
        (list.left >= header.getBoundingClientRect().right ||
          list.top >= header.getBoundingClientRect().bottom),
      fillsWidth: Math.abs(page.width - 2 * Number.parseFloat(paddingLeft) - list.width) <= 1,
      reachesBottom: Math.abs(page.bottom - Number.parseFloat(paddingBottom) - list.bottom) <= 1,
    };
  });
}

/** Lists categories and amounts in the open form that are cut off, and rows that do not end where the other fields do. */
function findPlannedExpenseProblems() {
  return browser.execute(() => {
    const form = document.querySelector("dialog[open] form");
    const context = document.createElement("canvas").getContext("2d");
    if (!form || !context) {
      throw new Error("There is no open form, or no way to measure text");
    }
    const problems: string[] = [];
    const formRight = form.getBoundingClientRect().right;
    for (const row of form.querySelectorAll("fieldset fieldset")) {
      const name = row.querySelector("legend")?.textContent;
      const ends = [...row.querySelectorAll("select, input, button")].map(
        (control) => control.getBoundingClientRect().right,
      );
      if (Math.abs(formRight - Math.max(...ends)) > 1) {
        problems.push(`${name} does not end where the form does`);
      }
      for (const control of row.querySelectorAll<HTMLSelectElement | HTMLInputElement>(
        "select, input",
      )) {
        const { font, paddingLeft, paddingRight } = getComputedStyle(control);
        context.font = font;
        const space =
          control.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight);
        const texts =
          control instanceof HTMLSelectElement
            ? [...control.options].map(({ text }) => text)
            : [control.value];
        for (const text of texts) {
          if (context.measureText(text).width > space) {
            problems.push(`${name} cuts off "${text}"`);
          }
        }
      }
    }
    return problems;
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

/** Shows the bar in every form it has at this window width, one after another. */
async function forEachBarForm(check: (form: string) => Promise<void>) {
  for (let count = 0; count < 2; count += 1) {
    await check((await barButton().getAttribute("aria-expanded")) === "true" ? "open" : "collapsed");
    await barButton().click();
    await waitUntilBarStops();
  }
}

/** Lists tooltips and notifications that are cut off, or that cover each other or the navigation. */
function findTooltipProblems() {
  return browser.execute(() => {
    const tooltip = document.querySelector('[role="tooltip"]');
    const notification = document.querySelector('[role="status"] > *');
    if (!tooltip || !notification) {
      return ["The tooltip or the notification is missing"];
    }
    const box = tooltip.getBoundingClientRect();
    const other = notification.getBoundingClientRect();
    const problems: string[] = [];
    const bar = document.querySelector("nav");
    const page = document.querySelector("main");
    // The page only leaves space for a bar that is beside it
    if (bar && page && getComputedStyle(page).marginRight !== "0px") {
      if (other.left < bar.getBoundingClientRect().right) {
        problems.push("The notification covers the navigation bar");
      }
    }
    if (box.left < 0 || box.right > window.innerWidth || box.bottom > window.innerHeight) {
      problems.push(`"${tooltip.textContent}" is cut off`);
    }
    if (
      box.left < other.right &&
      other.left < box.right &&
      box.top < other.bottom &&
      other.top < box.bottom
    ) {
      problems.push(`"${tooltip.textContent}" touches the notification`);
    }
    return problems;
  });
}

describe("The pages with entries, with every form of the navigation bar", () => {
  before(async () => {
    // The balance is far larger than anyone will need
    await startWithExpenses(10_000, 99_999_999_999);
    await openIncomeExpense();
    await logEntry({
      type: "Income",
      amount: "999999999.99",
      category: "Investments",
      note: `${LONG_WORD}\n${"A long note about dinner. ".repeat(12)}`,
    });
  });

  for (const [width, height] of [
    [360, 480],
    [360, 640],
    [768, 640],
    [1000, 760],
  ] as const) {
    it(`fit a window of ${width} by ${height} pixels`, async () => {
      await setWindowSize(width, height);
      await waitUntilBarStops();

      for (const [name, open] of [
        ["Home", openHome],
        ["Income/Expense", openIncomeExpense],
      ] as const) {
        await open();
        await waitUntilBarStops();
        await forEachBarForm(async (form) => {
          expect({ name, form, problems: await findLayoutProblems() }).toEqual({
            name,
            form,
            problems: [],
          });
        });
      }
    });

    it(`have room for tooltips and a notification at ${width} by ${height} pixels`, async () => {
      await logEntry({ type: "Income", amount: "999999999.99", category: "Investments" });
      await expect(confirmation()).toHaveText(/Successfully logged/);

      await forEachBarForm(async () => {
        const isStrip = await browser.execute(() => document.querySelector("nav")?.getBoundingClientRect().right === 64);
        const controls = [
          'header button[aria-label="Navigation bar"]',
          'header button[aria-label^="Pocket"]',
          ...(isStrip ? ["nav button"] : []),
        ];
        for (const control of controls) {
          await browser.execute(() => (document.activeElement as HTMLElement | null)?.blur());
          await pointAt(control);
          expect(await findTooltipProblems()).toEqual([]);
          await pointAwayFrom(control);
        }
      });
    });
  }
});

for (const width of [360, 768]) {
  describe(`In a window ${width} pixels wide`, () => {
    before(async () => {
      await startWithoutEntries();
      await openIncomeExpense();
      await setWindowSize(width, 640);
      await waitUntilBarStops();
    });

    it("fits the empty screen", async () => {
      expect(await findLayoutProblems()).toEqual([]);
      expect(await readPageLayout()).toEqual({
        isClearOfNavigation: true,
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
      await logEntry({ type: "Income", amount: "999999999.99", category: "Investments" });
      await logEntry({
        amount: "999999999.99",
        category: "Entertainment",
        note: `${LONG_WORD}\n${"A long note about dinner. ".repeat(12)}`,
      });
      await expect(confirmation()).toHaveText(/Successfully logged/);

      expect(await findLayoutProblems()).toEqual([]);
    });

    it("fits the edit dialog with errors, and the discard question", async () => {
      await entryRow(1).$('button[aria-label^="Edit "]').click();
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
      await entryRow(1).$('button[aria-label^="Delete "]').click();
      await expect(dialog("Delete this entry?")).toBeDisplayed();

      expect(await findLayoutProblems()).toEqual([]);
    });
  });
}

const PAGES = [
  ["Home", openHome],
  ["Income/Expense", openIncomeExpense],
  ["Accounts", openAccounts],
  ["Budget", openBudgets],
] as const;

/** Checks every page with every form of the bar. */
async function expectPagesToFit() {
  for (const [name, open] of PAGES) {
    await open();
    await waitUntilBarStops();
    await forEachBarForm(async (form) => {
      expect({ name, form, problems: await findLayoutProblems() }).toEqual({
        name,
        form,
        problems: [],
      });
    });
  }
}

/** For each negative balance, on how many lines its minus sign and the peso sign after it are. */
function countLinesOfMinusSigns() {
  return browser.execute(() =>
    [...document.querySelectorAll("main .break-all")]
      .filter((element) => element.textContent?.startsWith("-₱"))
      .map((element) => {
        const signs = document.createRange();
        signs.setStart(element.firstChild as Text, 0);
        signs.setEnd(element.firstChild as Text, 2);
        return new Set([...signs.getClientRects()].map(({ top }) => top)).size;
      }),
  );
}

/** Whether nothing around the tooltip cuts it off, and which text of the list it covers. */
function readTooltipPlace() {
  return browser.execute(() => {
    const tooltip = document.querySelector('[role="tooltip"]');
    if (!tooltip) {
      throw new Error("There is no tooltip");
    }
    const { left, right, top, bottom } = tooltip.getBoundingClientRect();
    let isWhole = left >= 0 && right <= window.innerWidth;
    for (let around = tooltip.parentElement; around; around = around.parentElement) {
      if (getComputedStyle(around).overflowY !== "visible") {
        const box = around.getBoundingClientRect();
        isWhole &&=
          left >= box.left && right <= box.right && top >= box.top - 1 && bottom <= box.bottom + 1;
      }
    }
    const covered = [...document.querySelectorAll("main li p, main li time, main li .break-all")]
      .filter((text) => {
        const box = text.getBoundingClientRect();
        return left < box.right && right > box.left && top < box.bottom && bottom > box.top;
      })
      .map((text) => text.textContent);
    return { isWhole, covered };
  });
}

async function expectDialogToFit(title: string) {
  await expect(dialog(title)).toBeDisplayed();
  expect({ title, problems: await findLayoutProblems() }).toEqual({ title, problems: [] });
  expect(await measureDistanceFromCenter()).toBeLessThanOrEqual(1);
}

async function discardChanges() {
  await pressEscape();
  await expectDialogToFit("Discard your changes?");
  await dialog("Discard your changes?").$("button=Discard changes").click();
}

describe("With 7 accounts, the longest name, and the largest balances", () => {
  before(startWithLargestBalances);

  for (const [width, height] of [
    [360, 480],
    [360, 640],
    [768, 640],
    [1000, 760],
  ] as const) {
    describe(`in a window of ${width} by ${height} pixels`, () => {
      before(async () => {
        await setWindowSize(width, height);
        await waitUntilBarStops();
      });

      it("every page fits", async () => {
        await expectPagesToFit();
      });

      it("every minus sign is beside its amount", async () => {
        for (const open of [openHome, openAccounts]) {
          await open();
          expect(await countLinesOfMinusSigns()).toEqual([1]);
        }
      });

      it("whole balances are shown on the cards and the Accounts page", async () => {
        await openHome();
        await expect($('main ul[aria-label="Accounts"]')).toHaveText(/-₱11,000,999,999,889\.99/);
        await openAccounts();
        await expect(accountRow(1)).toHaveText(expect.stringContaining(LONGEST_NAME));
        await expect(accountRow(1)).toHaveText(/-₱11,000,999,999,889\.99/);
      });

      it("the forms for a new and a saved account fit, with their errors", async () => {
        await openNewAccount();
        await expectDialogToFit("New account");
        await button("Save account").click();
        await expect(field("Name")).toBeFocused();
        await expectDialogToFit("New account");
        await pressEscape();
        await dialog("New account").waitForExist({ reverse: true });

        await accountRow(1).$('button[aria-label^="Edit "]').click();
        await field("Name").setValue(LONGEST_UNUSED_NAME);
        await button("Save changes").click();
        await expect(field("Name")).toBeFocused();
        await expectDialogToFit("Edit account");
        await discardChanges();
      });

      it("the tooltips of the actions are whole and cover no text, in the first and last row", async () => {
        for (const [list, open, actions] of [
          ["Accounts", openAccounts, ["Edit", "Delete"]],
          ["Entries", openIncomeExpense, ["Edit", "Delete"]],
          ["Budgets", openBudgets, ["Edit", "Copy", "Delete"]],
        ] as const) {
          await open();
          for (const row of [":first-child", ":last-child"]) {
            for (const action of actions) {
              const control = `section[aria-label="${list}"] li${row} button[aria-label^="${action} "]`;
              await $(control).scrollIntoView();
              await pointAt(control);
              await expect($('[role="tooltip"]')).toHaveText(action);
              expect({ list, row, action, ...(await readTooltipPlace()) }).toEqual({
                list,
                row,
                action,
                isWhole: true,
                covered: [],
              });
              await pointAwayFrom(control);
            }
          }
        }
        await openAccounts();
      });

      it("the balance in the form fits, with each of its errors", async () => {
        await openEditAccount(1);
        await expect(field("Balance")).toHaveValue("-11,000,999,999,889.99");
        await expectDialogToFit("Edit account");
        for (const [balance, message] of [
          ["-50", "The balance cannot be negative. Enter ₱0.00 or more."],
          [
            "1.234",
            "Enter a balance with only digits and up to two decimal places, such as 1,250.50.",
          ],
          ["1000000000", "Enter a balance of ₱999,999,999.99 or less."],
        ] as const) {
          await field("Balance").setValue(balance);
          await button("Save changes").click();
          await expect(field("Balance")).toBeFocused();
          await expect($(`p=${message}`)).toBeDisplayed();
          await expectDialogToFit("Edit account");
        }
        await field("Balance").clearValue();
        await button("Save changes").click();
        await expect($("p=Enter a balance.")).toBeDisplayed();
        await expectDialogToFit("Edit account");
        await discardChanges();
      });

      it("the account that a card opens is fully visible, with its outline", async () => {
        for (const position of [1, 4]) {
          await openHome();
          await accountCard(position).$("button").click();
          await waitUntilBarStops();

          await expect(accountRow(position)).toBeFocused();
          // The longest name is higher than the smallest window has room for
          if (position === 4) {
            expect(await isFocusFullyVisible()).toBe(true);
          }
          expect(await findLayoutProblems()).toEqual([]);
        }
      });

      it("the largest balance adjustment, its question, and its confirmation fit", async () => {
        await editAccount(1, { balance: "999999999.99" });
        await expect(confirmation()).toHaveText(/₱999,999,999\.99/);
        expect(await findLayoutProblems()).toEqual([]);
        for (const open of [openHome, openIncomeExpense]) {
          await open();
          await expect($("main")).toHaveText(/\+₱11,001,999,999,889\.98/);
          expect(await findLayoutProblems()).toEqual([]);
        }

        await entryRow(1).$('button[aria-label^="Delete "]').click();
        await expectDialogToFit("Delete this balance adjustment?");
        // Gives the account its balance back for the next size
        await button("Delete balance adjustment").click();
        await dialog("Delete this balance adjustment?").waitForExist({ reverse: true });
        await expect(confirmation()).toHaveText(/\+₱11,001,999,999,889\.98/);
        expect(await findLayoutProblems()).toEqual([]);
        await openAccounts();
      });

      it("the question and the explanation before deleting an account fit", async () => {
        await accountRow(3).$('button[aria-label^="Delete "]').click();
        await expectDialogToFit("Delete this account?");
        await pressEscape();
        await dialog("Delete this account?").waitForExist({ reverse: true });

        await accountRow(1).$('button[aria-label^="Delete "]').click();
        await expectDialogToFit("This account cannot be deleted.");
        await button("Close").click();
      });

      it("the form fits for an entry and a transfer, and shortens only the chosen account", async () => {
        await openIncomeExpense();
        await openNewEntry();
        await chooseOption("Account", LONGEST_NAME);
        await expect($("p*=This account is empty.")).toBeDisplayed();
        expect(await field("Account").getCSSProperty("text-overflow")).toMatchObject({
          value: "ellipsis",
        });
        await expectDialogToFit("New entry");

        await chooseType("Transfer");
        await button("Save transfer").click();
        await expect(field("Amount")).toBeFocused();
        await expectDialogToFit("New entry");
        await discardChanges();
      });

      it("a transfer, its form, its question, and its confirmation fit", async () => {
        await logEntry({
          type: "Income",
          amount: "999999999.99",
          category: "Investments",
          account: LONGEST_UNUSED_NAME,
        });
        await logTransfer({
          amount: "999999999.99",
          from: LONGEST_UNUSED_NAME,
          to: LONGEST_NAME,
          note: LONG_WORD,
        });
        await expect(confirmation()).toHaveText(/Successfully logged/);
        expect(await findLayoutProblems()).toEqual([]);
        await openHome();
        expect(await findLayoutProblems()).toEqual([]);
        await openIncomeExpense();

        await entryRow(1).$('button[aria-label^="Edit "]').click();
        await expectDialogToFit("Edit transfer");
        await pressEscape();
        await dialog("Edit transfer").waitForExist({ reverse: true });

        await entryRow(1).$('button[aria-label^="Delete "]').click();
        await expectDialogToFit("Delete this transfer?");
        // Keeps the second long name unused for the next size
        await button("Delete transfer").click();
        await dialog("Delete this transfer?").waitForExist({ reverse: true });
        await entryRow(1).$('button[aria-label^="Delete "]').click();
        await button("Delete entry").click();
        await dialog("Delete this entry?").waitForExist({ reverse: true });
      });
    });
  }
});

describe("With the longest name of a budget, the largest amounts, and nine categories", () => {
  before(startWithLargestBalances);

  for (const [width, height] of [
    [360, 480],
    [360, 640],
    [768, 640],
    [1000, 760],
  ] as const) {
    describe(`in a window of ${width} by ${height} pixels`, () => {
      before(async () => {
        await setWindowSize(width, height);
        await waitUntilBarStops();
        await openBudgets();
      });

      it("whole amounts are shown on both pages", async () => {
        await openHome();
        await expect(budgetOverview()).toHaveText(/Over by ₱10,999,999,999,890\.00/);
        await openBudgets();
        await expect(budgetRow(LONGEST_NAME)).toHaveText(
          /₱11,000,999,999,889\.99 of ₱999,999,999\.99 spent/,
        );
        await expect(budgetRow(LONGEST_NAME).$$("li")).toBeElementsArrayOfSize(9);
      });

      it("the form fits with every error at once", async () => {
        await openNewBudget();
        await expectDialogToFit("New budget");
        const withOne = await findPlannedExpenseProblems();
        for (let count = 1; count < 9; count += 1) {
          await button("Add category").click();
        }
        await expect(button("Add category")).not.toBeExisting();
        await fillInBudget({ startDate: "2026-12-31", endDate: "2026-12-30" });
        await button("Save budget").click();
        await expect(field("Name")).toBeFocused();
        await expect($$("p=Choose a category.")).toBeElementsArrayOfSize(9);
        await expectDialogToFit("New budget");
        const withNine = await findPlannedExpenseProblems();
        expect({ withOne, withNine }).toEqual({ withOne: [], withNine: [] });
        await discardChanges();
        await dialog("New budget").waitForExist({ reverse: true });
      });

      it("the form fits with the largest values, and its confirmation too", async () => {
        await budgetRow(LONGEST_NAME).$('button[aria-label^="Edit "]').click();
        await expect($("p=Planned: ₱8,999,999,999.91")).toBeDisplayed();
        await expect($("p=₱7,999,999,999.92 more than your expected income")).toBeDisplayed();
        await expectDialogToFit("Edit budget");
        expect(await findPlannedExpenseProblems()).toEqual([]);
        await button("Save changes").click();
        await dialog("Edit budget").waitForExist({ reverse: true });
        await expect(confirmation()).toHaveText(new RegExp(LONGEST_NAME));

        expect(await findLayoutProblems()).toEqual([]);
      });

      it("the delete question fits", async () => {
        await budgetRow(LONGEST_NAME).$('button[aria-label^="Delete "]').click();
        await expectDialogToFit("Delete this budget?");
        await pressEscape();
        await dialog("Delete this budget?").waitForExist({ reverse: true });
      });
    });
  }

  it("the home page fits at both sides of a page area of 720 pixels", async () => {
    // The bar has 224 pixels, and the page has 16 at each side
    for (const pageArea of [719, 720]) {
      await setWindowSize(pageArea + 224 + 32, 760);
      await openHome();
      await waitUntilBarStops();
      expect({ pageArea, problems: await findLayoutProblems() }).toEqual({ pageArea, problems: [] });
    }
  });
});

describe("Without accounts", () => {
  before(startWithoutAccounts);

  for (const [width, height] of [
    [360, 480],
    [768, 640],
    [1000, 760],
  ] as const) {
    it(`every page fits a window of ${width} by ${height} pixels`, async () => {
      await setWindowSize(width, height);
      await waitUntilBarStops();

      await expectPagesToFit();
    });
  }
});
