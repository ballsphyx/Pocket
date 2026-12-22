import { expect } from "@wdio/globals";
import { restartApp, startWithoutEntries } from "./support/app";
import { button, logEntry, totalBalance } from "./support/screen";

describe("The Total Balance", () => {
  before(startWithoutEntries);

  it("starts at zero", async () => {
    await expect(totalBalance()).toHaveText(/₱0\.00/);
  });

  it("goes up with income and down with an expense", async () => {
    await logEntry({ type: "Income", amount: "2000", category: "Salary" });
    await expect(totalBalance()).toHaveText(/₱2,000\.00/);

    await logEntry({ type: "Expense", amount: "12.50", category: "Food" });
    await expect(totalBalance()).toHaveText(/₱1,987\.50/);
  });

  it("does not change when an entry is rejected", async () => {
    await button("Save expense").click();

    await expect(totalBalance()).toHaveText(/₱1,987\.50/);
  });

  it("is the same after a restart", async () => {
    await restartApp();

    await expect(totalBalance()).toHaveText(/₱1,987\.50/);
  });

  it("can be negative, shown with a minus sign", async () => {
    await logEntry({ type: "Expense", amount: "2017.50", category: "Housing" });

    await expect(totalBalance()).toHaveText(/-₱30\.00/);
  });
});
