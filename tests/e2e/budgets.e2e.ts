import { $, $$, browser, expect } from "@wdio/globals";
import { restartApp, startWithAccounts, startWithBudgets, startWithoutAccounts } from "./support/app";
import {
  addAccount,
  addBudget,
  addLoan,
  budgetOverview,
  budgetRow,
  budgetsPanel,
  button,
  chooseOption,
  confirmation,
  dayFromToday,
  dialog,
  editAccount,
  entryRow,
  field,
  fillInBudget,
  isInReach,
  listBudgets,
  listPlannedExpenses,
  logEntry,
  logTransfer,
  openAccounts,
  openBudgets,
  openHome,
  openIncomeExpense,
  openLoans,
  openNewBudget,
  pageButton,
  payLoan,
  plannedExpense,
  pressEscape,
  setWindowSize,
  totalBalance,
  writeDay,
} from "./support/screen";

const PRESETS = ["1 week", "Half a month", "1 month", "1 year"] as const;

/** The same day of a later month, or its last day if it does not have that day. */
function addMonths(day: string, months: number): string {
  const [year = 0, month = 0, dayOfMonth = 0] = day.split("-").map(Number);
  const lastDay = new Date(year, month + months, 0, 12).getDate();
  return writeDay(new Date(year, month - 1 + months, Math.min(dayOfMonth, lastDay), 12));
}

function findDayBefore(day: string): string {
  const [year = 0, month = 0, dayOfMonth = 0] = day.split("-").map(Number);
  return writeDay(new Date(year, month - 1, dayOfMonth - 1, 12));
}

/** The last day of each preset, worked out separately from the app. All of them start today. */
function findPresetEnd(preset: (typeof PRESETS)[number]): string {
  const today = dayFromToday(0);
  return {
    "1 week": dayFromToday(6),
    "Half a month": dayFromToday(14),
    "1 month": findDayBefore(addMonths(today, 1)),
    "1 year": findDayBefore(addMonths(today, 12)),
  }[preset];
}

/** What the app shows for a range that starts today, such as "Dec 24, 2026 – Jan 23, 2027 · 31 days". */
function describeRangeUntil(endDate: string): string {
  const startDate = dayFromToday(0);
  const show = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${day}T12:00`).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      ...options,
    });
  const isSameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  const start = show(startDate, isSameYear ? {} : { year: "numeric" });
  const days = Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86_400_000) + 1;
  return `${start} – ${show(endDate, { year: "numeric" })} · ${days} days`;
}

/** The number of days in the open form, once it is there. */
async function expectDayCount(text: string) {
  await expect(dialog("New budget").$('[aria-live="polite"]')).toHaveText(text);
}

describe("Planning a budget", () => {
  before(startWithoutAccounts);

  it("opens the Budget page, marks its button, and says that there are none", async () => {
    await openBudgets();

    await expect($("h1")).toHaveText("Budget");
    await expect(pageButton("Budget")).toHaveAttribute("aria-current", "page");
    await expect(budgetsPanel()).toHaveText(/You have no budgets yet\./);
  });

  it("points out everything that is missing or wrong, and saves nothing", async () => {
    await openNewBudget();
    await fillInBudget({ startDate: "2026-12-31", endDate: "2026-12-30" });
    await button("Save budget").click();

    for (const message of [
      "Enter a name.",
      "The end date cannot be before the start date.",
      "Choose a category.",
    ]) {
      await expect($(`p=${message}`)).toBeDisplayed();
    }
    await expect($$("p=Enter an amount.")).toBeElementsArrayOfSize(2);
    await expect(field("Name")).toBeFocused();
    await expect(budgetsPanel()).toHaveText(/You have no budgets yet\./);
  });

  it("removes the message about the dates when one of them changes", async () => {
    await field("Start date").setValue("2026-12-18");

    await $("p=The end date cannot be before the start date.").waitForExist({ reverse: true });
    await expectDayCount("13 days");
  });

  it("shows the dates of each preset, and has fields only for a custom range", async () => {
    for (const preset of PRESETS) {
      await fillInBudget({ preset });

      await expectDayCount(describeRangeUntil(findPresetEnd(preset)));
      await expect(field("Start date")).not.toBeExisting();
      await expect(field("End date")).not.toBeExisting();
    }

    await chooseOption("Date range", "Custom range");

    await expect(field("Start date")).toHaveValue(dayFromToday(0));
    await expect(field("End date")).toHaveValue(findPresetEnd("1 year"));
  });

  it("shows how much of the expected income is planned", async () => {
    await fillInBudget({
      expectedIncome: "20000",
      planned: [
        { category: "Food", amount: "6000" },
        { category: "Transport", amount: "2000" },
      ],
    });

    await expect($("p=Planned: ₱8,000.00")).toBeDisplayed();
    await expect($("p=₱12,000.00 left to plan")).toBeDisplayed();
    await plannedExpense(1).$("input").setValue("19000");
    await expect($("p=₱1,000.00 more than your expected income")).toBeDisplayed();
  });

  it("asks before it discards a budget", async () => {
    await pressEscape();
    await dialog("Discard your changes?").waitForDisplayed();
    await button("Discard changes").click();
    await dialog("New budget").waitForExist({ reverse: true });

    await expect(budgetsPanel()).toHaveText(/You have no budgets yet\./);
  });

  it("adds a budget for a preset range, confirms it, and lists it", async () => {
    await addBudget({
      name: "Everyday",
      preset: "1 year",
      expectedIncome: "240,000",
      planned: [
        { category: "Transport", amount: "24,000.50" },
        { category: "Food", amount: "72,000" },
      ],
    });

    await expect(confirmation()).toHaveText(/Successfully added\s+Everyday/);
    await expect(button("Add budget")).toBeFocused();
    await expectEveryday();
  });

  it("adds a budget with dates of its own", async () => {
    const [startDate, endDate] = [dayFromToday(400), dayFromToday(412)];
    await openNewBudget();
    await fillInBudget({
      name: "Trip",
      startDate,
      endDate,
      expectedIncome: "5000",
      planned: [{ category: "Food", amount: "5000" }],
    });
    await expectDayCount("13 days");
    await expect($("p=Everything is planned")).toBeDisplayed();
    await button("Save budget").click();
    await dialog("New budget").waitForExist({ reverse: true });

    await expect(budgetRow("Trip")).toHaveText(/· 13 days/);
    expect(await listBudgets()).toEqual(["Everyday", "Trip"]);
  });

  it("still lists them after a restart", async () => {
    await restartApp();
    await openBudgets();

    expect(await listBudgets()).toEqual(["Everyday", "Trip"]);
    await expectEveryday();
  });

  async function expectEveryday() {
    const row = budgetRow("Everyday");
    await expect(row).toHaveText(new RegExp(describeRangeUntil(findPresetEnd("1 year"))));
    await expect(row).toHaveText(/₱0\.00 of ₱240,000\.00 spent/);
    await expect(row).toHaveText(/₱0\.00 of ₱240,000\.00 received/);
    await expect(row).toHaveText(/Planned: ₱96,000\.50/);
    await expect(row).toHaveText(/Food[\s\S]*₱72,000\.00[\s\S]*Transport[\s\S]*₱24,000\.50/);
  }
});

/** Every text of a listed budget, in order. */
async function readBudget(name: string) {
  await budgetRow(name).waitForDisplayed();
  return browser.execute(
    (row: HTMLElement) =>
      [...row.querySelectorAll("h3, p")].map(({ textContent }) => textContent),
    (await budgetRow(name).getElement()) as unknown as HTMLElement,
  );
}

/** What is red in a listed budget, and how full each red bar is. */
function listRed(name: string) {
  return browser.execute((budgetName: string) => {
    const heading = [...document.querySelectorAll("h3")].find(
      ({ textContent }) => textContent === budgetName,
    );
    const red = [...(heading?.closest("li")?.querySelectorAll<HTMLElement>("*") ?? [])];
    return {
      texts: red
        .filter((element) => element.classList.contains("text-danger"))
        .map(({ textContent }) => textContent),
      bars: red
        .filter((element) => element.classList.contains("bg-danger"))
        .map((element) => element.offsetWidth === element.parentElement?.offsetWidth),
    };
  }, name);
}

/** Opens Income/Expense, logs an entry for today, and returns to the budgets. */
async function logToday(values: Parameters<typeof logEntry>[0]) {
  await openIncomeExpense();
  await logEntry(values);
  await openBudgets();
}

describe("Seeing how a budget is going", () => {
  const FROM_YESTERDAY = { startDate: dayFromToday(-1), endDate: dayFromToday(1) };

  before(async () => {
    await startWithBudgets([
      {
        name: "Groceries",
        ...FROM_YESTERDAY,
        expectedIncomeCentavos: 2_000_000,
        planned: { food: 300_000 },
      },
      {
        name: "Trip",
        startDate: dayFromToday(0),
        endDate: dayFromToday(0),
        expectedIncomeCentavos: 100_000,
        planned: { food: 50_000, transport: 50_000 },
      },
      {
        name: "Next",
        startDate: dayFromToday(1),
        endDate: dayFromToday(3),
        expectedIncomeCentavos: 100_000,
        planned: { food: 50_000 },
      },
    ]);
    await setWindowSize(1000, 760);
    await openIncomeExpense();
    // From before both budgets, so that it only makes the expenses possible
    await logEntry({
      type: "Income",
      amount: "9000",
      category: "Salary",
      date: dayFromToday(-5),
      time: "08:00",
    });
    await openBudgets();
  });

  it("says which budgets are current, and what is left of them", async () => {
    expect(await listBudgets()).toEqual(["Trip", "Groceries", "Next"]);
    await expect(budgetRow("Trip")).toHaveText(/Current[\s\S]*1 day · Last day/);
    await expect(budgetRow("Groceries")).toHaveText(/Current[\s\S]*3 days · 2 days left/);
    await expect(budgetRow("Next")).toHaveText(/Upcoming.*· 3 daysRemaining/s);
  });

  it("counts an expense in every budget that includes its day", async () => {
    await logToday({ amount: "1200", category: "Food" });
    await $('button[aria-label="Show categories, Groceries"]').click();

    const groceries = await readBudget("Groceries");
    expect(groceries).toContain("₱18,800.00");
    expect(groceries).toContain("₱1,200.00 of ₱20,000.00 spent");
    expect(groceries).toContain("₱1,800.00 left");
    expect(groceries).toContain("₱1,200.00 of ₱3,000.00 spent");
    expect(await listRed("Groceries")).toEqual({ texts: [], bars: [] });
    expect(await readBudget("Next")).toContain("₱0.00 of ₱1,000.00 spent");
  });

  it("says in red by how much a budget and a category are over, with a full bar", async () => {
    expect(await listRed("Trip")).toEqual({
      texts: ["Over by ₱200.00", "Over by ₱700.00"],
      bars: [true, true],
    });
    expect(await readBudget("Trip")).toContain("₱500.00 left");
  });

  it("goes back when the expense is deleted", async () => {
    await openIncomeExpense();
    await entryRow(1).$("button[aria-label^='Delete']").click();
    await dialog("Delete this entry?").$("button=Delete entry").click();
    await dialog("Delete this entry?").waitForExist({ reverse: true });
    await openBudgets();
    await $('button[aria-label="Show categories, Groceries"]').click();

    const groceries = await readBudget("Groceries");
    expect(groceries).toContain("₱20,000.00");
    expect(groceries).toContain("₱3,000.00 left");
    expect(await listRed("Trip")).toEqual({ texts: [], bars: [] });
  });

  it("takes an expense without a plan from what remains, and says that it was not planned", async () => {
    await logToday({ amount: "500", category: "Health" });

    const groceries = await readBudget("Groceries");
    expect(groceries).toContain("₱19,500.00");
    expect(groceries).toContain("₱500.00 of this was not planned");
  });

  it("shows received income without changing what remains", async () => {
    await logToday({ type: "Income", amount: "15000", category: "Salary" });

    const groceries = await readBudget("Groceries");
    expect(groceries).toContain("₱15,000.00 of ₱20,000.00 received");
    expect(groceries).toContain("₱19,500.00");
  });

  it("ignores transfers and changed balances", async () => {
    const before = await readBudget("Groceries");
    await openAccounts();
    await addAccount({ name: "GCash", type: "E-wallet" });
    await editAccount(1, { balance: "12345" });
    await openIncomeExpense();
    await logTransfer({ amount: "100", from: "Wallet", to: "GCash" });
    await openBudgets();

    expect(await readBudget("Groceries")).toEqual(before);
  });
});

describe("Correcting, copying, and deleting a budget", () => {
  const now = new Date();
  const firstOfMonth = writeDay(new Date(now.getFullYear(), now.getMonth(), 1, 12));
  const lastOfMonth = writeDay(new Date(now.getFullYear(), now.getMonth() + 1, 0, 12));

  /** Presses one of the buttons of a listed budget, and waits for what it opens. */
  async function press(action: "Edit" | "Copy" | "Delete", name: string, title: string) {
    await budgetRow(name).$(`button[aria-label^="${action} "]`).click();
    await dialog(title).waitForDisplayed();
  }

  async function readEverythingElse() {
    await openAccounts();
    const accounts = await $('section[aria-label="Accounts"]').getText();
    await openIncomeExpense();
    const entries = await $('section[aria-label="Entries"]').getText();
    await openBudgets();
    return { accounts, entries };
  }

  before(async () => {
    await startWithBudgets([
      {
        name: "Monthly",
        startDate: firstOfMonth,
        endDate: lastOfMonth,
        expectedIncomeCentavos: 2_000_000,
        planned: { food: 300_000, transport: 200_000 },
      },
      {
        name: "Ten days",
        startDate: dayFromToday(100),
        endDate: dayFromToday(109),
        expectedIncomeCentavos: 100_000,
        planned: { food: 50_000 },
      },
    ]);
    await setWindowSize(1000, 760);
    await openIncomeExpense();
    await logEntry({ amount: "800", category: "Food" });
    await openBudgets();
  });

  it("keeps the budget as it was when an edit is cancelled", async () => {
    const before = await readBudget("Monthly");
    await press("Edit", "Monthly", "Edit budget");
    await expect(field("Name")).toHaveValue("Monthly");
    await expect(field("Expected income")).toHaveValue("20,000.00");
    await fillInBudget({ name: "Other", planned: [{ category: "Food", amount: "1" }] });

    await dialog("Edit budget").$("button=Cancel").click();
    await dialog("Discard your changes?").waitForDisplayed();
    await button("Discard changes").click();
    await dialog("Edit budget").waitForExist({ reverse: true });

    expect(await readBudget("Monthly")).toEqual(before);
  });

  it("follows a changed plan and changed dates", async () => {
    expect(await readBudget("Monthly")).toContain("₱2,200.00 left");
    await press("Edit", "Monthly", "Edit budget");
    await fillInBudget({ planned: [{ category: "Food", amount: "2000" }] });
    await button("Save changes").click();
    await dialog("Edit budget").waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/Successfully updated\s*Monthly/);
    expect(await readBudget("Monthly")).toContain("₱1,200.00 left");

    await press("Edit", "Monthly", "Edit budget");
    await fillInBudget({ startDate: dayFromToday(1), endDate: dayFromToday(5) });
    await button("Save changes").click();
    await dialog("Edit budget").waitForExist({ reverse: true });
    expect(await readBudget("Monthly")).toContain("₱0.00 of ₱20,000.00 spent");

    await press("Edit", "Monthly", "Edit budget");
    await fillInBudget({ preset: "1 month" });
    await button("Save changes").click();
    await dialog("Edit budget").waitForExist({ reverse: true });
    expect(await readBudget("Monthly")).toContain("₱800.00 of ₱20,000.00 spent");
  });

  it("copies a month from today to the month after it, and leaves the original as it was", async () => {
    const original = await readBudget("Monthly");
    await press("Copy", "Monthly", "New budget");
    await expect(field("Name")).toHaveValue("Monthly");
    const startOfCopy = addMonths(dayFromToday(0), 1);
    await expect(field("Start date")).toHaveValue(startOfCopy);
    await expect(field("End date")).toHaveValue(findDayBefore(addMonths(startOfCopy, 1)));
    await fillInBudget({ name: "Next month", planned: [{ category: "Food", amount: "2500" }] });
    await button("Save budget").click();
    await dialog("New budget").waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/Successfully added\s*Next month/);
    const copy = await readBudget("Next month");
    expect(copy).toContain("₱2,500.00 left");
    expect(copy).toContain("₱0.00 of ₱20,000.00 spent");
    expect(await readBudget("Monthly")).toEqual(original);
  });

  it("copies 10 days to the 10 days after them", async () => {
    await press("Copy", "Ten days", "New budget");

    await expect(field("Start date")).toHaveValue(dayFromToday(110));
    await expect(field("End date")).toHaveValue(dayFromToday(119));
    await expectDayCount("10 days");
    // Nothing was changed, so nothing is asked
    await dialog("New budget").$("button=Cancel").click();
    await dialog("New budget").waitForExist({ reverse: true });
    expect(await listBudgets()).toEqual(["Monthly", "Next month", "Ten days"]);
  });

  it("deletes a budget after a question, and nothing else", async () => {
    const before = await readEverythingElse();
    await press("Delete", "Monthly", "Delete this budget?");
    await expect(dialog("Delete this budget?")).toHaveText(/Monthly/);
    await button("Keep budget").click();
    await dialog("Delete this budget?").waitForExist({ reverse: true });
    expect(await listBudgets()).toContain("Monthly");

    await press("Delete", "Monthly", "Delete this budget?");
    await button("Delete budget").click();
    await dialog("Delete this budget?").waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/Successfully deleted\s*Monthly/);
    await expect(budgetsPanel()).toBeFocused();
    expect(await listBudgets()).toEqual(["Next month", "Ten days"]);
    expect(await readEverythingElse()).toEqual(before);
    await openHome();
    await expect(budgetOverview()).toHaveText(/You have no budget for today\./);
  });
});

describe("What remains, beside the Total Balance", () => {
  it("follows the example of the owner", async () => {
    await startWithBudgets([
      {
        name: "Everyday",
        startDate: dayFromToday(0),
        endDate: dayFromToday(0),
        expectedIncomeCentavos: 60_000,
        planned: { food: 40_000 },
      },
    ]);
    await openIncomeExpense();
    // The account starts with ₱1,000.00
    await logEntry({ amount: "200", category: "Other", date: dayFromToday(-3), time: "08:00" });
    await openHome();
    await expect(totalBalance()).toHaveText(/₱800\.00/);

    await openIncomeExpense();
    await logEntry({ amount: "300", category: "Food" });
    await logEntry({ amount: "200", category: "Health" });

    await openHome();
    await expect(totalBalance()).toHaveText(/₱300\.00/);
    await openBudgets();
    expect(await readBudget("Everyday")).toContain("₱100.00");
    expect(await readBudget("Everyday")).toContain("₱500.00 of ₱600.00 spent");
  });
});

describe("Planning loans", () => {
  const JANUARY = { startDate: "2099-01-01", endDate: "2099-01-31" };
  const dueNotPlanned = (name: string) => budgetRow(name).$("p=Due and not planned:");
  /** The texts of the options in the first planned expense of the open form. */
  const listOptions = () =>
    browser.execute(() =>
      [...(document.querySelectorAll("dialog[open] fieldset select")[0]?.children ?? [])].map(
        ({ textContent }) => textContent,
      ),
    );

  async function saveChanges() {
    await button("Save changes").click();
    await dialog("Edit budget").waitForExist({ reverse: true });
  }

  before(async () => {
    await startWithAccounts([{ name: "GCash", type: "eWallet", startCentavos: 1_000_000 }]);
    await openLoans();
    await addLoan({
      kind: "installment",
      name: "Home Credit",
      bill: "1500",
      totalPayments: "12",
      nextDueDate: "2099-01-15",
    });
  });

  it("fills in what is due on the chosen dates, and only that", async () => {
    await openBudgets();
    await openNewBudget();
    expect(await listPlannedExpenses()).toEqual(["Choose a category"]);

    await fillInBudget(JANUARY);
    await browser.waitUntil(async () => (await listPlannedExpenses()).length === 2);
    expect(await listPlannedExpenses()).toEqual([
      "Choose a category",
      "Home Credit: 1,500.00",
    ]);

    await fillInBudget({ startDate: "2099-02-01", endDate: "2099-02-10" });
    await browser.waitUntil(async () => (await listPlannedExpenses()).length === 1);
    expect(await listOptions()).toContain("Home Credit · ₱18,000.00 left · Due Jan 15, 2099");
    await button("Cancel").click();
    await button("Discard changes").click();
    await dialog("New budget").waitForExist({ reverse: true });
  });

  it("offers a debt without due dates in the dropdown", async () => {
    await openLoans();
    await addLoan({ kind: "borrowed", amount: "3000", name: "Ana" });
    await openBudgets();
    await openNewBudget();

    expect((await listOptions()).slice(-2)).toEqual([
      "Home Credit · ₱18,000.00 left · Due Jan 15, 2099",
      "Ana's debt · ₱3,000.00 left · No due date",
    ]);
    await fillInBudget({
      name: "This week",
      preset: "1 week",
      expectedIncome: "20000",
      planned: [
        { category: "Home Credit · ₱18,000.00 left · Due Jan 15, 2099", amount: "1500" },
        { category: "Ana's debt · ₱3,000.00 left · No due date", amount: "1000" },
      ],
    });
    await button("Save budget").click();
    await dialog("New budget").waitForExist({ reverse: true });

    await expect(budgetRow("This week")).toHaveText(/Ana's debt[\s\S]*₱0\.00 of ₱1,000\.00 spent/);
  });

  it("counts a payment for its loan, on the Budget page and the home page", async () => {
    await openLoans();
    await payLoan("Home Credit");

    await openBudgets();
    await expect(budgetRow("This week")).toHaveText(/₱18,500\.00/);
    await expect(budgetRow("This week")).toHaveText(
      /Home Credit[\s\S]*₱1,500\.00 of ₱1,500\.00 spent/,
    );
    await openHome();
    await expect(budgetOverview()).toHaveText(/Home Credit/);
    await expect(budgetOverview()).toHaveText(/₱18,500\.00/);
  });

  it("says that a payment was not planned in a budget without its loan", async () => {
    await openBudgets();
    await addBudget({
      name: "Only food",
      preset: "1 week",
      expectedIncome: "2000",
      planned: [{ category: "Food", amount: "100" }],
    });

    await expect(budgetRow("Only food")).toHaveText(/₱1,500\.00 of this was not planned/);
    await expect(budgetRow("Only food")).toHaveText(/₱500\.00/);
  });

  it("does not change a budget when money is borrowed", async () => {
    const before = await budgetRow("Only food").getText();
    await openLoans();
    await addLoan({ kind: "borrowed", amount: "700", name: "Carlo" });
    await openBudgets();

    expect(await budgetRow("Only food").getText()).toBe(before);
  });

  it("points out a loan that was added after the budget, and adds it with one button", async () => {
    await addBudget({
      ...JANUARY,
      name: "January",
      expectedIncome: "20000",
      planned: [{ category: "Food", amount: "6000" }],
    });
    await expect(dueNotPlanned("January")).not.toBeExisting();
    await openLoans();
    await addLoan({
      kind: "installment",
      name: "Phone",
      bill: "1500",
      totalPayments: "2",
      nextDueDate: "2099-01-15",
    });

    await openBudgets();
    await expect(dueNotPlanned("January")).toBeDisplayed();
    await expect(budgetRow("January").$("li=Phone ₱1,500.00")).toBeDisplayed();

    await budgetRow("January").$("button=Add to this budget").click();
    await dialog("Edit budget").waitForDisplayed();
    expect(await listPlannedExpenses()).toEqual([
      "Food: 6,000.00",
      "Phone: 1,500.00",
    ]);
    // Nothing was changed by the user yet
    await pressEscape();
    await dialog("Edit budget").waitForExist({ reverse: true });
    await expect(dueNotPlanned("January")).toBeDisplayed();

    await budgetRow("January").$("button=Add to this budget").click();
    await saveChanges();

    await expect(dueNotPlanned("January")).not.toBeExisting();
    await expect(confirmation()).toHaveText(/January/);
  });

  it("still has the loans after a restart", async () => {
    await restartApp();
    await openBudgets();

    // After a start, only the first budget shows its categories
    await budgetRow("This week").$("button=Show categories").click();
    await expect(budgetRow("This week")).toHaveText(/Ana's debt/);
    await budgetRow("January").$("button=Show categories").click();
    await expect(budgetRow("January")).toHaveText(/Phone[\s\S]*₱0\.00 of ₱1,500\.00 spent/);
  });
});

describe("A long list of budgets", () => {
  before(async () => {
    await startWithBudgets(
      Array.from({ length: 15 }, (_, index) => ({
        name: `Budget ${index + 1}`,
        startDate: dayFromToday(index + 1),
        endDate: dayFromToday(index + 1),
        expectedIncomeCentavos: 100_000,
        planned: { food: 50_000 },
      })),
    );
    await setWindowSize(1000, 760);
    await openBudgets();
  });

  it("scrolls to its end while Add budget stays in reach", async () => {
    const { isLonger, isAtEnd } = await browser.execute(() => {
      const list = document.querySelector('section[aria-label="Budgets"] ul')?.parentElement;
      if (!list) {
        throw new Error("There is no list");
      }
      const isLongerThanPanel = list.scrollHeight > list.clientHeight;
      list.scrollTo(0, list.scrollHeight);
      return {
        isLonger: isLongerThanPanel,
        isAtEnd: list.scrollTop + list.clientHeight >= list.scrollHeight - 1,
      };
    });

    expect({ isLonger, isAtEnd }).toEqual({ isLonger: true, isAtEnd: true });
    await expect(budgetRow("Budget 15")).toBeDisplayed({ withinViewport: true });
    expect(await isInReach('section[aria-label="Budgets"] button')).toEqual({
      canBePressed: true,
      canHaveFocus: true,
    });
  });
});
