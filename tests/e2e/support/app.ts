import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { rm } from "node:fs/promises";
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

/** Opens the app with no saved entries. */
export async function startWithoutEntries() {
  await closeApp();
  await rm(dataFolder, { recursive: true, force: true, maxRetries: 5 });
  await openApp();
}

/** Opens the app with many equal expenses, one for each minute since midnight on November 1. */
export async function startWithExpenses(count: number, amountCentavos = 100) {
  // The app creates its database the first time it loads entries
  await startWithoutEntries();
  await $("p*=Nothing here yet").waitForDisplayed();
  await closeApp();

  const database = new DatabaseSync(join(dataFolder, "pocket.db"));
  database
    .prepare(
      `WITH RECURSIVE numbers (number) AS (
         SELECT 0 UNION ALL SELECT number + 1 FROM numbers WHERE number + 1 < ?
       )
       INSERT INTO entries (entry_type, amount_centavos, category, occurred_at)
       SELECT 'expense', ?, 'food',
              strftime('%Y-%m-%dT%H:%M', '2026-11-01', '+' || number || ' minutes')
       FROM numbers`,
    )
    .run(count, amountCentavos);
  database.close();

  await openApp();
}

async function closeApp() {
  await browser.closeWindow().catch(() => {
    // The app can exit before it answers, which is what closing it should do
  });
  await browser.waitUntil(async () => !(await isAppRunning()), {
    timeoutMsg: "The app was still running after its window was closed",
  });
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
