import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "../../..");

export const appBinary = path.join(
  repositoryRoot,
  "src-tauri/target/debug",
  process.platform === "win32" ? "pocket.exe" : "pocket",
);

/** Test entries go here, never into the user's own data folder. */
export const dataFolder = path.join(repositoryRoot, "tests/e2e/.data");

export const logFolder = path.join(repositoryRoot, "tests/e2e/logs");
