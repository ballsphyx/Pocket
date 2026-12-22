import { selectMainWindow, stopRestartedApp } from "./support/app";
import { appBinary, dataFolder, logFolder } from "./support/paths";

export const config: WebdriverIO.Config = {
  runner: "local",
  specs: ["./**/*.e2e.ts"],
  // Every test uses the same data folder, so only one may run at a time
  maxInstances: 1,
  services: [
    [
      "@wdio/tauri-service",
      {
        driverProvider: "embedded",
        appBinaryPath: appBinary,
        env: { POCKET_DATA_DIR: dataFolder },
      },
    ],
  ],
  capabilities: [{ browserName: "tauri" }],
  framework: "mocha",
  mochaOpts: { ui: "bdd", timeout: 60_000 },
  reporters: ["spec"],
  logLevel: "warn",
  outputDir: logFolder,
  waitforTimeout: 5_000,
  before: selectMainWindow,
  after: stopRestartedApp,
};
