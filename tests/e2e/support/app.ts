import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { $, browser } from "@wdio/globals";
import { appBinary, dataFolder } from "./paths";

/**
 * The app started by `openApp`. The service starts the first one itself, and stops only that one.
 * Only one app is ever open: each is closed before the next one starts.
 */
let restartedApp: ChildProcess | undefined;

// Closes the window even when a test run stops early
process.once("exit", () => restartedApp?.kill());

/**
 * Tells the service which window to use. Otherwise it looks for the active one before every element
 * lookup, which takes 5 seconds each time without the optional `tauri-plugin-wdio`.
 */
export async function selectMainWindow() {
  await browser.switchToWindow("main");
}

/**
 * Closes the app and opens it again with the same saved entries, as a user would. Returns when it was
 * started, as `performance.now()` gives it.
 */
export async function restartApp() {
  await closeApp();
  const startedAt = performance.now();
  await openApp();
  return startedAt;
}

/** Opens the app as after its installation, with no accounts and no entries. */
export async function startWithoutAccounts() {
  await closeApp();
  await rm(dataFolder, { recursive: true, force: true, maxRetries: 5 });
  await openApp();
}

export interface SavedAccount {
  name: string;
  type: "cash" | "eWallet" | "bank";
  /** Income that it starts with, so that money can be taken from it. That is an entry too, and the oldest. */
  startCentavos?: number;
}

/** The only account of most tests. The form chooses it by itself. */
const WALLET: SavedAccount = { name: "Wallet", type: "cash" };

/** Opens the app with these accounts, and no entries except for the money they start with. */
export function startWithAccounts(accounts: SavedAccount[]) {
  return startWithDatabase((database) => insertAccounts(database, accounts));
}

/** Opens the app with one account and no entries. */
export function startWithoutEntries() {
  return startWithAccounts([WALLET]);
}

/** Opens the app with one account that has ₱1,000.00, which came from its only entry. */
export function startWithMoney() {
  return startWithAccounts([{ ...WALLET, startCentavos: 100_000 }]);
}

/** Opens the app with a database that the app itself created and `fill` added to. */
async function startWithDatabase(fill: (database: DatabaseSync) => void) {
  await startWithoutAccounts();
  // The app creates its database the first time it reads it
  await $("p*=Nothing here yet").waitForDisplayed();
  await closeApp();

  const database = new DatabaseSync(join(dataFolder, "pocket.db"));
  fill(database);
  database.close();

  await openApp();
}

export interface SavedBudget {
  name: string;
  startDate: string;
  endDate: string;
  expectedIncomeCentavos: number;
  /** The centavos for each category key. */
  planned: Record<string, number>;
}

/** Opens the app with these budgets and one account that has ₱1,000.00. */
export function startWithBudgets(budgets: SavedBudget[]) {
  return startWithDatabase((database) => {
    insertAccounts(database, [{ ...WALLET, startCentavos: 100_000 }]);
    insertBudgets(database, budgets);
  });
}

const EXPENSE_CATEGORIES = [
  "food",
  "transport",
  "housing",
  "utilities",
  "health",
  "shopping",
  "entertainment",
  "education",
  "other",
];

function planEveryCategory(centavos: number): Record<string, number> {
  return Object.fromEntries(EXPENSE_CATEGORIES.map((category) => [category, centavos]));
}

function insertBudgets(database: DatabaseSync, budgets: SavedBudget[]) {
  const insertion = database.prepare(
    "INSERT INTO budgets (name, start_date, end_date, expected_income_centavos) VALUES (?, ?, ?, ?)",
  );
  const plannedInsertion = database.prepare(
    "INSERT INTO planned_expenses (budget_id, category, amount_centavos) VALUES (?, ?, ?)",
  );
  for (const { name, startDate, endDate, expectedIncomeCentavos, planned } of budgets) {
    const { lastInsertRowid } = insertion.run(name, startDate, endDate, expectedIncomeCentavos);
    for (const [category, centavos] of Object.entries(planned)) {
      plannedInsertion.run(lastInsertRowid, category, centavos);
    }
  }
}

function insertAccounts(database: DatabaseSync, accounts: SavedAccount[]) {
  const insertion = database.prepare(
    "INSERT INTO accounts (name, name_key, account_type) VALUES (?, ?, ?)",
  );
  const incomeInsertion = database.prepare(
    `INSERT INTO entries (entry_type, amount_centavos, account_id, category, occurred_at)
     VALUES ('income', ?, ?, 'other', '2020-01-01T00:00')`,
  );
  for (const { name, type, startCentavos } of accounts) {
    const { lastInsertRowid } = insertion.run(name, name.toLowerCase(), type);
    if (startCentavos !== undefined) {
      incomeInsertion.run(startCentavos, lastInsertRowid);
    }
  }
}

/** The first version of the database, exactly as it was released. */
const OLD_SCHEMA = `CREATE TABLE entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_type TEXT NOT NULL CHECK (entry_type IN ('income', 'expense')),
    amount_centavos INTEGER NOT NULL CHECK (amount_centavos BETWEEN 1 AND 99999999999),
    category TEXT NOT NULL,
    note TEXT,
    occurred_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX entries_newest_first ON entries (occurred_at DESC, id DESC);
  PRAGMA user_version = 1;`;

/**
 * Opens the app with a database from before accounts existed, which `sql` adds to. Returns when it was started, as
 * `performance.now()` gives it.
 */
export async function startWithOldDatabase(sql: string) {
  await closeApp();
  await rm(dataFolder, { recursive: true, force: true, maxRetries: 5 });
  await mkdir(dataFolder, { recursive: true });
  changeDatabase(`${OLD_SCHEMA} ${sql}`);
  const startedAt = performance.now();
  await openApp();
  return startedAt;
}

/**
 * Takes the budgets out of the open app's database, which is then as before they existed, and opens it again.
 * Returns when it was started, like `restartApp`.
 */
export async function restartWithDatabaseBeforeBudgets() {
  changeDatabase(
    `DROP TABLE preferences; DROP TABLE planned_loans; DROP TABLE loans; DROP TABLE planned_expenses;
     DROP TABLE budgets;
     PRAGMA user_version = 3;`,
  );
  return restartApp();
}

/** Takes only the loans out of the open app's database, and opens it again. Otherwise like the one above. */
export async function restartWithDatabaseBeforeLoans() {
  changeDatabase(`DELETE FROM entries WHERE loan_id IS NOT NULL;
    DROP TABLE preferences; DROP TABLE planned_loans; DROP TABLE loans; PRAGMA user_version = 4;`);
  return restartApp();
}

/** Takes the choice of a look out of the open app's database, and opens it again. */
export async function restartWithDatabaseBeforeSakuraMode() {
  changeDatabase("DROP TABLE preferences; PRAGMA user_version = 5;");
  return restartApp();
}

/** Takes only the choice between dark and light out of the open app's database, and opens it again. */
export async function restartWithDatabaseBeforeLightMode() {
  changeDatabase("ALTER TABLE preferences DROP COLUMN mode; PRAGMA user_version = 6;");
  return restartApp();
}

/** Lets the open app fail to save a look, until `allowSavingLook`. */
export function refuseSavingLook() {
  changeDatabase(
    "CREATE TRIGGER refuse BEFORE INSERT ON preferences BEGIN SELECT RAISE(ABORT, 'refused'); END;",
  );
}

export function allowSavingLook() {
  changeDatabase("DROP TRIGGER refuse;");
}

/** Changes the database from outside the app. It waits while the app is still saving something. */
export function changeDatabase(sql: string) {
  const database = new DatabaseSync(join(dataFolder, "pocket.db"), { timeout: 5_000 });
  database.exec(sql);
  database.close();
}

/**
 * Opens the app with many equal expenses, one for each minute since midnight on November 1. The account is negative
 * unless it starts with enough money, which is then one more entry.
 */
export function startWithExpenses(count: number, amountCentavos = 100, startCentavos?: number) {
  return startWithDatabase((database) => {
    insertAccounts(database, [{ ...WALLET, startCentavos }]);
    insertExpenses(database, count, amountCentavos);
  });
}

/** As many expenses, transfers, accounts, and budgets as the app has to stay fast with. */
export const LARGE_HISTORY = { expenses: 10_000, transfers: 1_000, accounts: 20, budgets: 100 };

/**
 * Adds 100 loans of ₱1.00 a day to a large history. Each has 100 payments from the second account, and as many left.
 * Every budget plans half of the loans, and the other half are due and not planned.
 */
const LARGE_LOANS = `WITH RECURSIVE numbers (number) AS (
    SELECT 1 UNION ALL SELECT number + 1 FROM numbers WHERE number < 100
  )
  INSERT INTO loans
    (id, kind, name, amount_centavos, payment_count, paid_before_count, next_due_date, payment_interval)
  SELECT number, 'installment', 'Loan ' || number, 100, 200, 0, '2026-11-01', 'daily' FROM numbers;
  WITH RECURSIVE numbers (number) AS (
    SELECT 1 UNION ALL SELECT number + 1 FROM numbers WHERE number < 100
  )
  INSERT INTO entries (entry_type, loan_id, account_id, amount_centavos, occurred_at)
  SELECT 'payment', loans.id, 2, 100, '2026-11-02T09:00' FROM loans, numbers;
  INSERT INTO planned_loans (budget_id, loan_id, amount_centavos)
  SELECT budgets.id, loans.id, 100 FROM budgets, loans WHERE loans.id <= 50;`;

/**
 * Opens the app with `LARGE_HISTORY`. Each expense is ₱1.00 from the first account. The transfers are older,
 * and each moves ₱1.00 from the second account to the third. These first two accounts start with ₱20,000.00.
 * Every budget includes every entry and plans every category, which takes the longest.
 */
export function startWithLargeHistory({ hasLoans = false } = {}) {
  return startWithDatabase((database) => {
    insertAccounts(
      database,
      Array.from({ length: LARGE_HISTORY.accounts }, (_, index) => ({
        name: `Account ${index + 1}`,
        type: "bank" as const,
        startCentavos: index < 2 ? 2_000_000 : undefined,
      })),
    );
    database
      .prepare(
        `WITH RECURSIVE numbers (number) AS (
           SELECT 0 UNION ALL SELECT number + 1 FROM numbers WHERE number + 1 < ?
         )
         INSERT INTO entries (entry_type, amount_centavos, account_id, to_account_id, occurred_at)
         SELECT 'transfer', 100, 2, 3,
                strftime('%Y-%m-%dT%H:%M', '2026-10-01', '+' || number || ' minutes')
         FROM numbers`,
      )
      .run(LARGE_HISTORY.transfers);
    insertExpenses(database, LARGE_HISTORY.expenses, 100);
    insertBudgets(
      database,
      Array.from({ length: LARGE_HISTORY.budgets }, (_, index) => ({
        name: `Budget ${index + 1}`,
        startDate: "1900-01-01",
        endDate: "9999-12-31",
        expectedIncomeCentavos: 2_000_000,
        planned: planEveryCategory(100_000),
      })),
    );
    if (hasLoans) {
      database.exec(LARGE_LOANS);
    }
  });
}

/** The longest name that an account can have, which cannot wrap between words. */
export const LONGEST_NAME = "Pinakanakakapagpabagabag".repeat(3).slice(0, 50);
export const LONGEST_UNUSED_NAME = "W".repeat(50);

/**
 * Opens the app with 7 accounts. The first has the longest name and ₱11,000,000,000,000 less than nothing, and
 * the second has as much more. That is far more than anyone will need. The first of 2 budgets has the longest name
 * too, plans the largest amount for every category, and includes all of this.
 */
export function startWithLargestBalances() {
  return startWithDatabase((database) => {
    insertAccounts(database, [
      { name: LONGEST_NAME, type: "eWallet" },
      { name: "Savings", type: "bank" },
      { name: LONGEST_UNUSED_NAME, type: "eWallet" },
      { name: "GCash", type: "eWallet" },
      { name: "Maya", type: "eWallet" },
      { name: "BPI", type: "bank" },
      { name: "Wallet", type: "cash" },
    ]);
    insertExpenses(database, 11_001, 99_999_999_999);
    database.exec(
      `INSERT INTO entries (entry_type, amount_centavos, account_id, category, occurred_at)
       SELECT 'income', amount_centavos, 2, 'investments', occurred_at FROM entries`,
    );
    const largest = {
      expectedIncomeCentavos: 99_999_999_999,
      planned: planEveryCategory(99_999_999_999),
    };
    insertBudgets(database, [
      { ...largest, name: LONGEST_NAME, startDate: "2026-11-01", endDate: "9999-12-31" },
      { ...largest, name: LONGEST_UNUSED_NAME, startDate: "9999-12-31", endDate: "9999-12-31" },
    ]);
  });
}

/**
 * Opens the app with a loan of each kind with the longest names, the largest amounts, and as many payments as possible.
 * The first account has the longest name too. A budget has a loan, a deleted one, and one that is due and not planned.
 */
export function startWithLargestLoans() {
  return startWithDatabase((database) => {
    insertAccounts(database, [
      { name: LONGEST_NAME, type: "eWallet", startCentavos: 99_999_999_999 },
      { name: "Wallet", type: "cash" },
    ]);
    insertBudgets(database, [
      {
        name: LONGEST_NAME,
        startDate: "2026-11-01",
        endDate: "9999-12-31",
        expectedIncomeCentavos: 99_999_999_999,
        planned: { food: 99_999_999_999 },
      },
    ]);
    database.exec(
      `INSERT INTO loans
         (id, kind, name, amount_centavos, account_id, loan_date, payment_count, paid_before_count,
          next_due_date, payment_interval)
       VALUES
         (1, 'installment', '${LONGEST_NAME}', 99999999999, NULL, NULL, 3650, 1500, '2020-01-01', 'daily'),
         (2, 'borrowed', '${LONGEST_UNUSED_NAME}', 99999999999, 1, '2026-12-01', 3650, 0, NULL, 'daily'),
         (3, 'lent', '${LONGEST_NAME}', 99999999999, 1, '2026-12-01', NULL, 0, NULL, NULL);
       INSERT INTO entries (entry_type, loan_id, account_id, amount_centavos, occurred_at)
       VALUES
         ('borrowing', 2, 1, 99999999999, '2026-12-01T09:00'),
         ('lending', 3, 1, 99999999999, '2026-12-01T09:00'),
         ('repayment', 3, 1, 88888888888, '2026-12-02T09:00');
       WITH RECURSIVE numbers (number) AS (
         SELECT 1 UNION ALL SELECT number + 1 FROM numbers WHERE number < 150
       )
       INSERT INTO entries (entry_type, loan_id, account_id, amount_centavos, occurred_at)
       SELECT 'payment', 1, 1, 99999999999, '2026-12-03T09:00' FROM numbers;
       INSERT INTO planned_loans (budget_id, loan_id, deleted_loan_label, amount_centavos)
       VALUES (1, 1, NULL, 99999999999), (1, 9, '${LONGEST_NAME}', 99999999999);`,
    );
  });
}

/** They all belong to the first account. */
function insertExpenses(database: DatabaseSync, count: number, amountCentavos: number) {
  database
    .prepare(
      `WITH RECURSIVE numbers (number) AS (
         SELECT 0 UNION ALL SELECT number + 1 FROM numbers WHERE number + 1 < ?
       )
       INSERT INTO entries (entry_type, amount_centavos, account_id, category, occurred_at)
       SELECT 'expense', ?, 1, 'food',
              strftime('%Y-%m-%dT%H:%M', '2026-11-01', '+' || number || ' minutes')
       FROM numbers`,
    )
    .run(count, amountCentavos);
}

async function closeApp() {
  await browser.closeWindow().catch(() => {
    // The app can exit before it answers, which is what closing it should do
  });
  await browser.waitUntil(async () => !(await isAppRunning()), {
    timeoutMsg: "The app was still running after its window was closed",
  });
  // It stops answering before it has exited, and may still have to save something
  const app = restartedApp;
  if (app) {
    await browser.waitUntil(() => app.exitCode !== null || app.signalCode !== null, {
      interval: 10,
      timeoutMsg: "The app did not exit after its window was closed",
    });
  }
  await stopRestartedApp();
}

async function openApp() {
  restartedApp = spawn(appBinary, {
    env: {
      ...process.env,
      POCKET_DATA_DIR: dataFolder,
      TAURI_WEBDRIVER_PORT: String(browser.options.port),
    },
    stdio: "ignore",
  });
  await browser.waitUntil(isAppRunning, {
    interval: 20,
    timeout: 20_000,
    timeoutMsg: "The app did not start again",
  });
  await browser.reloadSession();
  await selectMainWindow();
  // The window opens before the page is drawn
  await $("header").waitForExist();
}

export async function stopRestartedApp() {
  const app = restartedApp;
  restartedApp = undefined;
  if (!app || app.exitCode !== null || app.signalCode !== null) {
    return;
  }
  const exited = once(app, "exit");
  app.kill();
  await exited;
}

async function isAppRunning() {
  try {
    const response = await fetch(`http://127.0.0.1:${browser.options.port}/status`);
    return response.ok;
  } catch {
    return false;
  }
}
