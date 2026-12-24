import { $, browser, expect } from "@wdio/globals";
import { restartApp, startWithAccounts, startWithoutAccounts } from "./support/app";
import {
  accountCard,
  accountCards,
  accountRow,
  accountRows,
  accountsPanel,
  addAccount,
  button,
  confirmation,
  dialog,
  chooseOption,
  entryRow,
  entryRows,
  field,
  isInReach,
  logEntry,
  logTransfer,
  measure,
  openAccounts,
  openHome,
  openIncomeExpense,
  openNewAccount,
  recentRow,
  pageButton,
  pressEscape,
  setWindowSize,
  totalBalance,
} from "./support/screen";

const PAGE_BUTTON = "nav button";
const IN_REACH = { canBePressed: true, canHaveFocus: true };
const OUT_OF_REACH = { canBePressed: false, canHaveFocus: false };

describe("Adding accounts", () => {
  before(startWithoutAccounts);

  it("opens the Accounts page, marks its button, and says that there are none", async () => {
    await openAccounts();

    await expect($("h1")).toHaveText("Accounts");
    await expect(pageButton("Accounts")).toHaveAttribute("aria-current", "page");
    await expect(accountsPanel()).toHaveText(/You have no accounts yet\./);
    await expect(button("Add account")).toBeDisplayed();
  });

  it("points out a missing name and type, and saves nothing", async () => {
    await openNewAccount();
    await button("Save account").click();

    await expect($("p=Enter a name.")).toBeDisplayed();
    await expect($("p=Choose a type.")).toBeDisplayed();
    await expect(field("Name")).toBeFocused();
    await expect(accountRows()).toBeElementsArrayOfSize(0);
  });

  it("keeps the navigation bar out of reach while the form is open", async () => {
    expect(await isInReach(PAGE_BUTTON)).toEqual(OUT_OF_REACH);

    await pressEscape();
    await dialog("New account").waitForExist({ reverse: true });

    expect(await isInReach(PAGE_BUTTON)).toEqual(IN_REACH);
  });

  it("adds an e-wallet, confirms it, and lists it with ₱0.00", async () => {
    await addAccount({ name: "GCash", type: "E-wallet" });

    await expect(confirmation()).toHaveText(/Successfully added\s+GCash/);
    await expect(accountRows()).toBeElementsArrayOfSize(1);
    await expect(accountRow(1)).toHaveText(/GCash.*₱0\.00.*E-wallet/s);
    await expect(button("Add account")).toBeFocused();
  });

  it("refuses a name that is used, whatever its case, and keeps the values", async () => {
    await openNewAccount();
    await field("Name").setValue(" gcash ");
    await dialog("New account").$("label=Bank").click();
    await button("Save account").click();

    await expect(
      $("p=You already have an account named GCash. Choose another name."),
    ).toBeDisplayed();
    await expect(field("Name")).toHaveValue(" gcash ", { trim: false });
    await expect(accountRows()).toBeElementsArrayOfSize(1);

    await pressEscape();
    await dialog("Discard your changes?").$("button=Discard changes").click();
    await dialog("New account").waitForExist({ reverse: true });
  });

  it("lists every account in order, also after a restart", async () => {
    await addAccount({ name: "Wallet", type: "Cash" });
    await addAccount({ name: "BPI", type: "Bank" });

    for (const isRestarted of [false, true]) {
      if (isRestarted) {
        await restartApp();
        await openAccounts();
      }
      await expect(accountRows()).toBeElementsArrayOfSize(3);
      await expect(accountRow(1)).toHaveText(/GCash.*₱0\.00.*E-wallet/s);
      await expect(accountRow(2)).toHaveText(/Wallet.*₱0\.00.*Cash/s);
      await expect(accountRow(3)).toHaveText(/BPI.*₱0\.00.*Bank/s);
      await expect(button("Add account")).toBeDisplayed();
    }
  });
});

describe("Accounts on the home page", () => {
  const TOTAL = 'section[aria-label="Total Balance"]';
  const CARD = 'main ul[aria-label="Accounts"] > li';
  const RECENT = 'section[aria-label="Recently added"]';
  const accountsUpTo = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      name: `Account ${index + 1}`,
      type: "bank" as const,
    }));

  function readTextSizes() {
    return browser.execute(
      (selectors: string[]) =>
        selectors.map((selector) => {
          const balance = document.querySelector(selector);
          return balance ? Number.parseFloat(getComputedStyle(balance).fontSize) : Number.NaN;
        }),
      [`${TOTAL} > :last-child`, `${CARD} > button > :last-child`],
    );
  }

  describe("with three", () => {
    before(async () => {
      await startWithAccounts([
        { name: "Wallet", type: "cash", startCentavos: 10_000 },
        { name: "GCash", type: "eWallet" },
        { name: "BPI", type: "bank" },
      ]);
      await setWindowSize(1000, 760);
    });

    it("shows each beside the Total Balance, smaller than it", async () => {
      await expect(accountCards()).toBeElementsArrayOfSize(3);
      await expect(accountCard(1)).toHaveText(/Wallet\s*Cash\s*₱100\.00/);
      await expect(accountCard(2)).toHaveText(/GCash\s*E-wallet\s*₱0\.00/);
      await expect(accountCard(3)).toHaveText(/BPI\s*Bank\s*₱0\.00/);

      const [total, card] = await measure(TOTAL, CARD);
      expect(card?.left).toBeGreaterThanOrEqual(total?.right ?? Number.NaN);
      expect(card?.top).toBe(total?.top);
      const [totalSize = Number.NaN, cardSize = Number.NaN] = await readTextSizes();
      expect(cardSize).toBeLessThan(totalSize);
    });

    it("shows the new balances after logging, editing, and deleting an entry", async () => {
      await openIncomeExpense();
      await logEntry({ amount: "30", category: "Food", account: "Wallet" });
      await openHome();
      await expect(accountCard(1)).toHaveText(/₱70\.00/);
      await expect(accountCard(2)).toHaveText(/₱0\.00/);
      await expect(totalBalance()).toHaveText(/₱70\.00/);

      await openIncomeExpense();
      await entryRow(1).$('button[aria-label^="Edit "]').click();
      await field("Amount").setValue("45");
      await dialog("Edit entry").$("button=Save changes").click();
      await dialog("Edit entry").waitForExist({ reverse: true });
      await openHome();
      await expect(accountCard(1)).toHaveText(/₱55\.00/);

      await openIncomeExpense();
      await entryRow(1).$('button[aria-label^="Delete "]').click();
      await dialog("Delete this entry?").$("button=Delete entry").click();
      await dialog("Delete this entry?").waitForExist({ reverse: true });
      await openHome();
      await expect(accountCard(1)).toHaveText(/Wallet\s*Cash\s*₱100\.00/);
    });

    it("shows the new balances of both accounts after a transfer", async () => {
      await openIncomeExpense();
      await logTransfer({ amount: "20", from: "Wallet", to: "GCash" });

      await openHome();

      await expect(accountCard(2)).toHaveText(/₱20\.00/);
      await expect(accountCard(1)).toHaveText(/₱80\.00/);
      await expect(totalBalance()).toHaveText(/₱100\.00/);
    });

    for (const { width, isBeside } of [
      { width: 928, isBeside: true },
      { width: 927, isBeside: false },
      { width: 360, isBeside: false },
    ]) {
      const place = isBeside ? "beside" : "between the list and";
      it(`shows them ${place} the Total Balance in a window ${width} pixels wide`, async () => {
        await setWindowSize(width, 760);

        const [total, card, recent] = await measure(TOTAL, CARD, RECENT);

        if (isBeside) {
          expect(card?.top).toBe(total?.top);
        } else {
          expect(card?.left).toBe(total?.left);
          expect(card?.top).toBeGreaterThanOrEqual(total?.bottom ?? Number.NaN);
        }
        expect(recent?.top).toBeGreaterThanOrEqual(card?.bottom ?? Number.NaN);
        const widthOf = (box: typeof total) => (box?.right ?? Number.NaN) - (box?.left ?? 0);
        expect(widthOf(card)).toBeLessThanOrEqual(widthOf(total));
      });
    }
  });

  for (const { count, rows } of [
    { count: 1, rows: [1] },
    { count: 2, rows: [1, 1] },
    { count: 3, rows: [2, 1] },
    { count: 4, rows: [2, 2] },
  ]) {
    it(`fills its space without a gap with ${count}`, async () => {
      await startWithAccounts(accountsUpTo(count));

      for (const width of [1000, 360]) {
        await setWindowSize(width, 760);
        const [total, list, ...cards] = await measure(
          TOTAL,
          'main ul[aria-label="Accounts"]',
          ...accountsUpTo(count).map((_, index) => `${CARD}:nth-child(${index + 1})`),
        );
        if (!total || !list) {
          throw new Error("The Total Balance or the list of accounts is missing");
        }

        const tops = [...new Set(cards.map(({ top }) => top))];
        const cardsByRow = tops.map((top) => cards.filter((card) => card.top === top));
        expect({ width, rows: cardsByRow.map((row) => row.length) }).toEqual({ width, rows });
        for (const row of cardsByRow) {
          expect(row[0]?.left).toBeCloseTo(list.left, 0);
          expect(row.at(-1)?.right).toBeCloseTo(list.right, 0);
        }
        const heights = cards.map(({ top, bottom }) => bottom - top);
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
        if (width === 1000) {
          expect(cards[0]?.top).toBeCloseTo(total.top, 0);
          expect(cards.at(-1)?.bottom).toBeCloseTo(total.bottom, 0);
        }
      }
    });
  }

  it("invites the user to add one when there are none, and opens the page for it", async () => {
    await startWithoutAccounts();
    await expect(
      $("p=You have no accounts yet. Add one on the Accounts page to start logging."),
    ).toBeDisplayed();
    await expect($("p=Nothing here yet.")).toBeDisplayed();

    await button("Go to Accounts").click();

    await expect($("h1")).toHaveText("Accounts");
    await expect($("main")).toBeFocused();
  });

  it("shows all 4 without scrolling when the app opens, and offers no more", async () => {
    await startWithAccounts(accountsUpTo(4));
    await setWindowSize(1000, 760);

    await expect(accountCards()).toBeElementsArrayOfSize(4);
    for (const position of [1, 2, 3, 4]) {
      await expect(accountCard(position).$("span=₱0.00")).toBeDisplayed({ withinViewport: true });
    }
    await expect(button("See more")).not.toBeExisting();
  });

  it("shows only the first 4 of 7, and leads to all of them", async () => {
    await startWithAccounts(accountsUpTo(7));
    await expect(accountCards()).toBeElementsArrayOfSize(4);
    await expect(accountCard(4)).toHaveText(/Account 4/);

    await button("See more").click();

    await expect($("h1")).toHaveText("Accounts");
    await expect(accountRows()).toBeElementsArrayOfSize(7);
  });
});

describe("Correcting accounts", () => {
  before(async () => {
    await startWithAccounts([
      { name: "Gcsh", type: "cash" },
      { name: "BPI", type: "bank", startCentavos: 20_000 },
      { name: "Maya", type: "eWallet" },
      { name: "Wallet", type: "cash" },
      { name: "Savings", type: "bank" },
    ]);
    await setWindowSize(1000, 760);
    await openIncomeExpense();
    await logTransfer({ amount: "50", from: "BPI", to: "Gcsh" });
    await logEntry({ amount: "10", category: "Food", account: "Gcsh" });
    await logEntry({ amount: "20", category: "Food", account: "Gcsh" });
    await openAccounts();
  });

  it("shows a new name everywhere, and changes no balance", async () => {
    await accountRow(1).$('button[aria-label^="Edit "]').click();
    await expect(field("Name")).toHaveValue("Gcsh");
    await field("Name").setValue("GCash");
    await button("Save changes").click();
    await dialog("Edit account").waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/Successfully updated\s*GCash/);
    await expect(accountRow(1)).toHaveText(/GCash\s*₱20\.00\s*Cash/);
    await expect(accountRow(2)).toHaveText(/BPI\s*₱150\.00\s*Bank/);
    await openIncomeExpense();
    await expect(entryRow(1)).toHaveText(/Food.*GCash/s);
    await expect(entryRow(2)).toHaveText(/Food.*GCash/s);
    await expect(entryRow(3)).toHaveText(/BPI → GCash/);
    await openHome();
    await expect(accountCard(1)).toHaveText(/GCash\s*Cash\s*₱20\.00/);
    await expect(recentRow(3)).toHaveText(/BPI → GCash/);
    await openAccounts();
  });

  it("shows a new type everywhere", async () => {
    await accountRow(1).$('button[aria-label^="Edit "]').click();
    await dialog("Edit account").$("label=E-wallet").click();
    await button("Save changes").click();
    await dialog("Edit account").waitForExist({ reverse: true });

    await expect(accountRow(1)).toHaveText(/GCash\s*₱20\.00\s*E-wallet/);
    await openHome();
    await expect(accountCard(1)).toHaveText(/GCash\s*E-wallet\s*₱20\.00/);
    await openAccounts();
  });

  it("asks before discarding changes, and then keeps the account", async () => {
    await accountRow(1).$('button[aria-label^="Edit "]').click();
    await field("Name").setValue("Other");
    expect(await isInReach(PAGE_BUTTON)).toEqual(OUT_OF_REACH);
    await pressEscape();
    await expect(dialog("Discard your changes?")).toBeDisplayed();
    await dialog("Discard your changes?").$("button=Discard changes").click();
    await dialog("Edit account").waitForExist({ reverse: true });

    await expect(accountRow(1)).toHaveText(/GCash/);
    expect(await isInReach(PAGE_BUTTON)).toEqual(IN_REACH);
  });

  it("explains what uses an account instead of deleting it", async () => {
    await accountRow(1).$('button[aria-label^="Delete "]').click();

    await expect(dialog("This account cannot be deleted.")).toHaveText(
      expect.stringContaining(
        "GCash is used by 2 entries and 1 transfer. Move them to another account or delete them first.",
      ),
    );
    expect(await isInReach(PAGE_BUTTON)).toEqual(OUT_OF_REACH);
    await button("Close").click();
    await dialog("This account cannot be deleted.").waitForExist({ reverse: true });
    await expect(accountRows()).toBeElementsArrayOfSize(5);
  });

  it("deletes an unused account, and shows the next one in its place at home", async () => {
    await openHome();
    await expect(accountCard(3)).toHaveText(/Maya/);
    await expect(accountCards()).toBeElementsArrayOfSize(4);
    await openAccounts();

    await accountRow(3).$('button[aria-label^="Delete "]').click();
    await expect(dialog("Delete this account?")).toHaveText(/Maya\s*E-wallet/);
    expect(await isInReach(PAGE_BUTTON)).toEqual(OUT_OF_REACH);
    await button("Delete account").click();
    await dialog("Delete this account?").waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/Successfully deleted\s*Maya/);
    await expect(accountRows()).toBeElementsArrayOfSize(4);
    await expect(accountsPanel()).toBeFocused();
    await openHome();
    await expect(accountCards()).toBeElementsArrayOfSize(4);
    await expect(accountCard(3)).toHaveText(/Wallet/);
    await expect(accountCard(4)).toHaveText(/Savings/);
  });

  it("deletes an account once its entries and transfers are moved or deleted", async () => {
    await openIncomeExpense();
    await entryRow(3).$('button[aria-label^="Delete "]').click();
    await button("Delete transfer").click();
    await dialog("Delete this transfer?").waitForExist({ reverse: true });
    for (const position of [1, 2]) {
      await entryRow(position).$('button[aria-label^="Edit "]').click();
      await chooseOption("Account", "BPI");
      await button("Save changes").click();
      await dialog("Edit entry").waitForExist({ reverse: true });
    }

    await openAccounts();
    await accountRow(1).$('button[aria-label^="Delete "]').click();
    await button("Delete account").click();
    await dialog("Delete this account?").waitForExist({ reverse: true });

    await expect(accountRows()).toBeElementsArrayOfSize(3);
    await expect(accountRow(1)).toHaveText(/BPI\s*₱170\.00/);
    await openHome();
    await expect(accountCard(1)).toHaveText(/BPI/);
    await openIncomeExpense();
    await expect(entryRows()).toBeElementsArrayOfSize(3);
  });
});
