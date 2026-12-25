import { $, $$, browser, expect } from "@wdio/globals";
import { restartApp, startWithAccounts } from "./support/app";
import {
  accountRow,
  addLoan,
  button,
  confirmation,
  dayFromToday,
  deleteLastPayment,
  deleteLoan,
  dialog,
  entryRow,
  entryRows,
  field,
  fillInLoan,
  fillInPayment,
  historyRows,
  isInReach,
  listDueDates,
  listLoans,
  loanDetails,
  loanRow,
  loansPanel,
  openAccounts,
  openEditLoan,
  openHome,
  openIncomeExpense,
  openLoan,
  openLoanButton,
  openLoans,
  openNewLoan,
  openPayment,
  pageButton,
  payLoan,
  pressEscape,
  receiveMoney,
  scheduleSwitch,
  setWindowSize,
  totalBalance,
} from "./support/screen";

/** A paid loan says so, and takes no more payments. */
async function expectPaid(name: string) {
  await expect(loanRow(name).$("p=Paid")).toBeDisplayed();
  await expect(loanRow(name).$("button*=Record")).not.toBeExisting();
}

async function expectBalance(position: number, balance: string) {
  await openAccounts();
  await expect(accountRow(position).$(`span=${balance}`)).toBeDisplayed();
}

const TOO_LITTLE = "This account has less than ₱1,500.00. Choose another one.";

describe("Keeping track of an installment loan", () => {
  before(() =>
    startWithAccounts([
      { name: "BPI", type: "bank", startCentavos: 500_000 },
      { name: "Wallet", type: "cash", startCentavos: 100_000 },
    ]),
  );

  it("opens the Loans page, marks its button, and says that there are none", async () => {
    await openLoans();

    await expect($("h1")).toHaveText("Loans");
    await expect(pageButton("Loans")).toHaveAttribute("aria-current", "page");
    await expect(loansPanel()).toHaveText(/You have no loans yet\./);
  });

  it("points out everything that is missing or wrong, and saves nothing", async () => {
    await openNewLoan();
    await fillInLoan({ kind: "installment", totalPayments: "0", alreadyMade: "1.5" });
    await button("Save loan").click();

    for (const message of [
      "Enter a name.",
      "Enter an amount.",
      "Enter a whole number from 1 to 3,650.",
      "Enter a date that exists.",
    ]) {
      await expect($(`p=${message}`)).toBeDisplayed();
    }
    await expect(field("Store or lender")).toBeFocused();
    await expect(field("Total payments")).toHaveValue("0");
    await expect(field("Payments already made")).toHaveValue("1.5");
    await expect(loansPanel()).toHaveText(/You have no loans yet\./);
  });

  it("asks before it discards a loan", async () => {
    await pressEscape();
    await dialog("Discard your changes?").waitForDisplayed();
    await expect($("p=The new loan will not be saved.")).toBeDisplayed();
    await button("Discard changes").click();
    await dialog("New loan").waitForExist({ reverse: true });
  });

  it("shows the total while it is filled in, and lists the loan with its due date", async () => {
    await openNewLoan();
    await fillInLoan({
      kind: "installment",
      name: "Home Credit",
      bill: "1500",
      totalPayments: "12",
      nextDueDate: "2099-01-15",
    });
    await expect($("p=Total: ₱18,000.00")).toBeDisplayed();
    await expect($("p=₱1,500.00 each payment")).toBeDisplayed();
    await button("Save loan").click();
    await dialog("New loan").waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/^Successfully added\s+Home Credit$/);
    for (const text of ["Installment · You owe", "Due Jan 15, 2099", "0/12 paid", "₱18,000.00 total"]) {
      await expect(loanRow("Home Credit").$(`p=${text}`)).toBeDisplayed();
    }
    await expectBalance(1, "₱5,000.00");
  });

  it("does not take a payment from an account that has too little", async () => {
    await openLoans();
    await openPayment("Home Credit");
    await fillInPayment({ account: "Wallet" });
    await button("Save payment").click();

    await expect($(`p=${TOO_LITTLE}`)).toBeDisplayed();
    await expect(loanRow("Home Credit")).toHaveText(/0\/12 paid/);
    await fillInPayment({ account: "BPI" });
    await expect($(`p=${TOO_LITTLE}`)).not.toBeExisting();
  });

  it("records a payment, which moves the due date and lowers the balance", async () => {
    await expect($("p=₱1,500.00 due Jan 15, 2099")).toBeDisplayed();
    await expect(field("Amount")).not.toBeExisting();
    await button("Save payment").click();
    await dialog("Record payment").waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/^Successfully recorded\s+Home Credit$/);
    await expect(loanRow("Home Credit")).toHaveText(/Due Feb 15, 2099/);
    await expect(loanRow("Home Credit")).toHaveText(/1\/12 paid/);
    await expectBalance(1, "₱3,500.00");
    await openIncomeExpense();
    await expect(entryRow(1)).toHaveText(/Loan payment/);
    await expect(entryRow(1)).toHaveText(/-₱1,500\.00/);
    await expect(entryRow(1)).toHaveText(/Home Credit/);
    await expect(entryRow(1).$("button")).not.toBeExisting();
  });

  it("counts payments that were already made, without changing a balance", async () => {
    await openLoans();
    await addLoan({
      kind: "installment",
      name: "Phone",
      bill: "1500",
      totalPayments: "12",
      alreadyMade: "4",
      nextDueDate: "2098-01-15",
    });

    await expect(loanRow("Phone")).toHaveText(/4\/12 paid/);
    await expect(loanRow("Phone")).toHaveText(/₱18,000\.00 total/);
    await expectBalance(1, "₱3,500.00");
  });

  it("still has everything after a restart, with the earliest due date first", async () => {
    await restartApp();

    await openLoans();
    expect(await listLoans()).toEqual(["Phone", "Home Credit"]);
    await expect(loanRow("Home Credit")).toHaveText(/Due Feb 15, 2099/);
    await expect(loanRow("Home Credit")).toHaveText(/1\/12 paid/);
    await expect(loanRow("Home Credit")).toHaveText(/₱18,000\.00 total/);
    await expectBalance(1, "₱3,500.00");
  });

  it("shows the next payment of each on the home page, which leads to all loans", async () => {
    await openHome();

    expect(await listLoans()).toEqual(["Phone", "Home Credit"]);
    await expect(loanRow("Phone")).toHaveText(
      /^Phone\s*₱1,500\.00\s*Due Jan 15, 2098 · Installment · You owe$/,
    );
    await expect(loanRow("Home Credit")).toHaveText(
      /^Home Credit\s*₱1,500\.00\s*Due Feb 15, 2099 · Installment · You owe$/,
    );
    await loansPanel().$("button=See all").click();

    await expect($("h1")).toHaveText("Loans");
    await expect(button("Add loan")).toBeDisplayed();
  });

  it("keeps Add loan in reach while a long list scrolls", async () => {
    await openLoans();
    for (const name of ["Fridge", "Laptop"]) {
      await addLoan({
        kind: "installment",
        name,
        bill: "1",
        totalPayments: "2",
        nextDueDate: dayFromToday(1),
      });
    }
    await setWindowSize(1000, 480);

    await browser.execute(() =>
      document.querySelector('section[aria-label="Loans"] li:last-child')?.scrollIntoView(),
    );

    const lastRow = await loanRow("Home Credit").getElement();
    await expect(lastRow).toBeDisplayedInViewport();
    expect(await isInReach('section[aria-label="Loans"] button')).toEqual({
      canBePressed: true,
      canHaveFocus: true,
    });
  });
});

describe("Borrowing from and lending to people", () => {
  before(async () => {
    await startWithAccounts([
      { name: "GCash", type: "eWallet", startCentavos: 20_000 },
      { name: "Cash", type: "cash", startCentavos: 80_000 },
    ]);
    await setWindowSize(1000, 760);
  });

  it("asks for a schedule only while that is turned on", async () => {
    await openLoans();
    await openNewLoan();
    await expect(scheduleSwitch()).not.toBeExisting();
    await fillInLoan({ kind: "lent" });
    await expect(scheduleSwitch()).not.toBeExisting();
    await fillInLoan({ kind: "borrowed" });
    await expect(field("Number of payments")).not.toBeExisting();

    await scheduleSwitch().click();
    await expect(scheduleSwitch()).toHaveAttribute("aria-checked", "true");
    await expect(field("Number of payments")).toBeDisplayed();
    await expect(field("How often")).toBeDisplayed();

    await scheduleSwitch().click();
    await expect(field("Number of payments")).not.toBeExisting();
    await expect(field("How often")).not.toBeExisting();
  });

  it("adds what is borrowed today to its account", async () => {
    await fillInLoan({ kind: "borrowed", amount: "3000", name: "Ana", account: "GCash" });
    await expect(
      $(
        "p=This loan is from today, so its amount will be added to the balance of the account.",
      ),
    ).toBeDisplayed();
    await button("Save loan").click();
    await dialog("New loan").waitForExist({ reverse: true });

    for (const text of ["Borrowed · You owe", "No due date", "₱0.00 of ₱3,000.00 paid"]) {
      await expect(loanRow("Ana").$(`p=${text}`)).toBeDisplayed();
    }
    await expectBalance(1, "₱3,200.00");
    await openHome();
    await expect(totalBalance()).toHaveText(/₱4,000\.00/);
  });

  it("changes no balance for a loan from an earlier day, and says so first", async () => {
    await openLoans();
    await openNewLoan();
    await fillInLoan({
      kind: "borrowed",
      amount: "3000",
      name: "Ana before",
      account: "GCash",
      date: dayFromToday(-1),
    });
    await expect(
      $("p=This loan is not from today, so the balance of the account will not change."),
    ).toBeDisplayed();
    await button("Save loan").click();
    await dialog("New loan").waitForExist({ reverse: true });

    await expect(loanRow("Ana before")).toBeDisplayed();
    await expectBalance(1, "₱3,200.00");
    await openIncomeExpense();
    // The money that both accounts started with, and what was borrowed today
    await expect(entryRows()).toBeElementsArrayOfSize(3);
  });

  it("takes what is lent from its account", async () => {
    await openLoans();
    await addLoan({ kind: "lent", amount: "500", name: "Ben", account: "Cash" });

    await expect(loanRow("Ben").$("p=Lent · Owed to you")).toBeDisplayed();
    await expectBalance(2, "₱300.00");
  });

  it("does not lend more than the account has", async () => {
    await openLoans();
    await openNewLoan();
    await fillInLoan({ kind: "lent", amount: "500", name: "Carl", account: "Cash" });
    await button("Save loan").click();

    await expect($("p*=This is more than the account has.")).toBeDisplayed();
    await expect(field("Amount")).toBeFocused();
    await pressEscape();
    await button("Discard changes").click();
    await dialog("New loan").waitForExist({ reverse: true });
    await expect(loanRow("Carl")).not.toBeExisting();
    await expectBalance(2, "₱300.00");
  });

  it("adds each amount that was paid back, but never more than is left", async () => {
    await openLoans();
    await receiveMoney("Ben", { amount: "200", account: "Cash" });
    await expect(loanRow("Ben")).toHaveText(/₱200\.00 of ₱500\.00 paid/);
    await expectBalance(2, "₱500.00");

    await openLoans();
    await openPayment("Ben", "Record money received");
    await expect($("p=₱300.00 left")).toBeDisplayed();
    await fillInPayment({ amount: "400" }, true);
    await button("Save payment").click();
    await expect($("p=Only ₱300.00 is left. Enter that or less.")).toBeDisplayed();

    await fillInPayment({ amount: "300" }, true);
    await button("Save payment").click();
    await dialog("Record money received").waitForExist({ reverse: true });
    await expectPaid("Ben");
    await expectBalance(2, "₱800.00");
  });

  it("pays back what was borrowed, after which every balance is as before", async () => {
    await openLoans();
    await payLoan("Ana", { amount: "3000", account: "GCash" });

    await expectPaid("Ana");
    await expectBalance(1, "₱200.00");
    await openHome();
    await expect(totalBalance()).toHaveText(/₱1,000\.00/);
  });

  it("splits a borrowed amount into payments that add up to it", async () => {
    await openLoans();
    await openNewLoan();
    await fillInLoan({
      kind: "borrowed",
      amount: "1000",
      name: "Dina",
      account: "GCash",
      schedule: { payments: "3", interval: "Weekly" },
    });
    await expect($("p=₱333.33 each payment, and ₱333.34 for the last")).toBeDisplayed();
    await button("Save loan").click();
    await dialog("New loan").waitForExist({ reverse: true });
    await payLoan("Dina");
    await payLoan("Dina");
    await openPayment("Dina");
    await expect($("p*=₱333.34 due")).toBeDisplayed();
    await button("Save payment").click();
    await dialog("Record payment").waitForExist({ reverse: true });

    await expectPaid("Dina");
    await expect(loanRow("Dina")).toHaveText(/3\/3 paid/);
    await expectBalance(1, "₱200.00");
    await expect($$("dialog")).toBeElementsArrayOfSize(0);
  });
});

describe("Looking at a loan in full", () => {
  before(async () => {
    await startWithAccounts([
      { name: "GCash", type: "eWallet", startCentavos: 1_000_000 },
      { name: "Cash", type: "cash", startCentavos: 80_000 },
    ]);
    await setWindowSize(1000, 760);
    await openLoans();
    await addLoan({
      kind: "installment",
      name: "Home Credit",
      bill: "1500",
      totalPayments: "12",
      nextDueDate: "2099-01-31",
    });
    for (let count = 0; count < 3; count += 1) {
      await payLoan("Home Credit", { account: "GCash" });
    }
  });

  it("shows every due date, what is paid and left, and the history", async () => {
    await openLoan("Home Credit");

    const details = loanDetails("Home Credit");
    await expect(details).toBeFocused();
    for (const text of [
      "₱13,500.00 left",
      "₱4,500.00 of ₱18,000.00 paid · 3/12 paid",
      "Next: ₱1,500.00 due Apr 30, 2099",
    ]) {
      await expect(details.$(`p=${text}`)).toBeDisplayed();
    }
    const dueDates = await listDueDates();
    expect(dueDates).toHaveLength(12);
    expect(dueDates.slice(1, 5)).toEqual([
      "2 Feb 28, 2099 ₱1,500.00 Paid",
      "3 Mar 31, 2099 ₱1,500.00 Paid",
      "4 Apr 30, 2099 ₱1,500.00 Unpaid",
      "5 May 31, 2099 ₱1,500.00 Unpaid",
    ]);
    await expect(historyRows()).toBeElementsArrayOfSize(3);
    await expect(historyRows()[0]).toHaveText(/Loan payment\s*-₱1,500\.00\s*GCash/);
  });

  it("goes back to the list with focus on the same loan", async () => {
    await button("Back to loans").click();

    await expect($('button[aria-label="Home Credit, open loan"]')).toBeFocused();
    await expect(button("Add loan")).toBeDisplayed();
  });

  it("can be opened and left with only the keyboard", async () => {
    await browser.keys("Enter");
    await expect(loanDetails("Home Credit")).toBeFocused();
    await browser.keys("Tab");
    await expect(button("Back to loans")).toBeFocused();
    await browser.keys("Enter");

    await expect($('button[aria-label="Home Credit, open loan"]')).toBeFocused();
  });

  it("opens the loan with the button of a notification, from another page", async () => {
    await payLoan("Home Credit", { account: "GCash" });
    await openHome();
    await openLoanButton("Home Credit").click();

    await expect(loanDetails("Home Credit")).toBeFocused();
    await expect(loanDetails("Home Credit").$("p=₱12,000.00 left")).toBeDisplayed();
    await expect($("h1")).toHaveText("Loans");
  });

  it("updates the open details when a payment is recorded in them", async () => {
    await loanDetails("Home Credit").$("button=Record payment").click();
    await fillInPayment({ account: "GCash" });
    await button("Save payment").click();
    await dialog("Record payment").waitForExist({ reverse: true });

    await expect(loanDetails("Home Credit").$("p=₱10,500.00 left")).toBeDisplayed();
    await expect(historyRows()).toBeElementsArrayOfSize(5);
    expect((await listDueDates())[4]).toBe("5 May 31, 2099 ₱1,500.00 Paid");
  });

  it("shows the list again when Loans is pressed in the navigation bar", async () => {
    await pageButton("Loans").click();

    await expect(loanDetails("Home Credit")).not.toBeExisting();
    await expect(loanRow("Home Credit")).toBeDisplayed();
  });

  it("does not open a loan when its button for a payment is pressed", async () => {
    await openPayment("Home Credit");
    await expect(loanDetails("Home Credit")).not.toBeExisting();
    await pressEscape();
    await dialog("Record payment").waitForExist({ reverse: true });
  });

  it("has the borrowing or lending itself in the history of a personal loan", async () => {
    await addLoan({ kind: "borrowed", amount: "3000", name: "Ana", account: "GCash" });
    await addLoan({
      kind: "lent",
      amount: "500",
      name: "Ben",
      account: "Cash",
      date: dayFromToday(-1),
    });

    await openLoan("Ana");
    await expect(historyRows()).toBeElementsArrayOfSize(1);
    await expect(historyRows()[0]).toHaveText(/Borrowed\s*\+₱3,000\.00\s*GCash/);
    await button("Back to loans").click();
    await openLoan("Ben");
    await expect(historyRows()[0]).toHaveText(
      /Lent\s*₱500\.00\s*Cash[\s\S]*Did not change the balance/,
    );
    await button("Back to loans").click();
  });

  it("counts payments that were already made, and says so", async () => {
    await addLoan({
      kind: "installment",
      name: "Phone",
      bill: "1500",
      totalPayments: "12",
      alreadyMade: "4",
      nextDueDate: "2099-01-15",
    });
    await openLoan("Phone");

    await expect(loanDetails("Phone").$("p=₱12,000.00 left")).toBeDisplayed();
    await expect($("p=4 payments were made before you added this loan.")).toBeDisplayed();
    const dueDates = await listDueDates();
    expect(dueDates).toHaveLength(8);
    expect(dueDates[0]).toBe("5 Jan 15, 2099 ₱1,500.00 Unpaid");
    await expect($("p=Nothing has been recorded yet.")).toBeDisplayed();
    await button("Back to loans").click();
  });

  it("shows 100 due dates at a time of the longest schedule", async () => {
    await addLoan({
      kind: "installment",
      name: "House",
      bill: "1",
      totalPayments: "3650",
      alreadyMade: "500",
      nextDueDate: "2098-01-01",
      interval: "Daily",
    });
    await openLoan("House");

    const firstDates = await listDueDates();
    expect(firstDates).toHaveLength(100);
    expect(firstDates[0]).toBe("501 Jan 1, 2098 ₱1.00 Unpaid");
    await $('button[aria-label="Show more payments"]').click();
    const moreDates = await listDueDates();
    expect(moreDates).toHaveLength(200);
    expect(moreDates.at(-1)).toMatch(/^700 /);
    await expect($('button[aria-label="Show earlier payments"]')).not.toBeExisting();
  });
});

describe("Correcting and deleting a loan", () => {
  before(async () => {
    await startWithAccounts([
      { name: "GCash", type: "eWallet", startCentavos: 1_000_000 },
      { name: "BPI", type: "bank", startCentavos: 500_000 },
    ]);
    await setWindowSize(1000, 760);
    await openLoans();
    await addLoan({
      kind: "installment",
      name: "Home Credit",
      bill: "1000",
      totalPayments: "12",
      nextDueDate: "2099-01-31",
    });
  });

  it("changes the bill and due date of a loan without payments, which its total follows", async () => {
    await openEditLoan("Home Credit");
    await expect(field("Store or lender")).toHaveValue("Home Credit");
    await expect(field("Bill")).toHaveValue("1,000.00");
    await expect($("label=Installment loan")).not.toBeExisting();
    await field("Bill").setValue("1500");
    await field("Next payment due").setValue("2099-03-31");
    await expect($("p=Total: ₱18,000.00")).toBeDisplayed();
    await button("Save changes").click();
    await dialog("Edit loan").waitForExist({ reverse: true });

    await expect(confirmation()).toHaveText(/^Successfully updated\s*Home Credit$/);
    await expect(loanRow("Home Credit").$("p=₱18,000.00 total")).toBeDisplayed();
    await openLoan("Home Credit");
    expect((await listDueDates()).slice(0, 2)).toEqual([
      "1 Mar 31, 2099 ₱1,500.00 Unpaid",
      "2 Apr 30, 2099 ₱1,500.00 Unpaid",
    ]);
    await button("Back to loans").click();
  });

  it("deletes a payment that was recorded twice", async () => {
    await payLoan("Home Credit", { account: "GCash" });
    await payLoan("Home Credit", { account: "GCash" });
    await expect(loanRow("Home Credit").$("p=2/12 paid")).toBeDisplayed();
    await openLoan("Home Credit");

    await historyRows()[0]?.$('button[aria-label^="Delete "]').click();
    const question = dialog("Delete this payment?");
    await expect(question.$("p=Home Credit")).toBeDisplayed();
    await expect(question.$("p=GCash will have ₱1,500.00 more.")).toBeDisplayed();
    await button("Keep payment").click();
    await expect(historyRows()).toBeElementsArrayOfSize(2);
    await deleteLastPayment();

    await expect(historyRows()).toBeElementsArrayOfSize(1);
    await expect(loanDetails("Home Credit").$("p*=1/12 paid")).toBeDisplayed();
    await expect(confirmation()).toHaveText(/^Successfully deleted\s*Home Credit$/);
    await expectBalance(1, "₱8,500.00");
    await openLoanButton("Home Credit").click();
    await expect(loanDetails("Home Credit")).toBeFocused();
    await button("Back to loans").click();
  });

  it("changes only the name of a loan with payments, and says why", async () => {
    await openEditLoan("Home Credit");
    const form = dialog("Edit loan");
    await expect(
      form.$(
        "p=Only the name can be changed, because this loan has payments. Delete them first to change anything else.",
      ),
    ).toBeDisplayed();
    await expect(form.$$("input")).toBeElementsArrayOfSize(1);
    await field("Store or lender").setValue("Home Credit PH");
    await button("Save changes").click();
    await form.waitForExist({ reverse: true });

    expect(await listLoans()).toEqual(["Home Credit PH"]);
    await openIncomeExpense();
    await expect(entryRow(1)).toHaveText(/Home Credit PH/);
  });

  it("moves the balance with the amount of a loan that was borrowed today", async () => {
    await openLoans();
    await addLoan({ kind: "borrowed", amount: "3000", name: "Ana", account: "BPI" });
    await expectBalance(2, "₱8,000.00");

    await openLoans();
    await openEditLoan("Ana");
    await field("Amount").setValue("2500");
    await button("Save changes").click();
    await dialog("Edit loan").waitForExist({ reverse: true });

    await expectBalance(2, "₱7,500.00");
  });

  it("asks before it deletes a loan, and says how each balance changes", async () => {
    await openLoans();
    await payLoan("Ana", { amount: "100", account: "GCash" });
    await loanRow("Ana").$('button[aria-label^="Delete "]').click();

    const question = dialog("Delete this loan?");
    await expect(button("Keep loan")).toBeFocused();
    for (const text of [
      "Ana",
      "GCash will have ₱100.00 more.",
      "BPI will have ₱2,500.00 less.",
      "This cannot be undone.",
    ]) {
      await expect(question.$(`p=${text}`)).toBeDisplayed();
    }
    await pressEscape();
    await question.waitForExist({ reverse: true });
    await expect(loanRow("Ana")).toBeDisplayed();
    await deleteLoan("Ana");

    await expect(confirmation()).toHaveText(/^Successfully deleted\s*Ana$/);
    await expect(openLoanButton("Ana")).not.toBeExisting();
    await expect(loansPanel()).toBeFocused();
    expect(await listLoans()).toEqual(["Home Credit PH"]);
    await expectBalance(1, "₱8,500.00");
    await expectBalance(2, "₱5,000.00");
  });

  it("closes the details of a deleted loan, after which every balance is as it was before", async () => {
    await openLoans();
    await openLoan("Home Credit PH");
    await deleteLastPayment();
    await expect($("p=Nothing has been recorded yet.")).toBeDisplayed();
    await expectBalance(1, "₱10,000.00");

    await openLoans();
    await openLoan("Home Credit PH");
    await loanDetails("Home Credit PH").$('button[aria-label^="Delete "]').click();
    await expect($("p=No balance will change.")).toBeDisplayed();
    await button("Delete loan").click();

    await expect($("p*=You have no loans yet.")).toBeDisplayed();
    await expect(loansPanel()).toBeFocused();
    await restartApp();
    await openLoans();
    await expect($("p*=You have no loans yet.")).toBeDisplayed();
    await expectBalance(1, "₱10,000.00");
    await expectBalance(2, "₱5,000.00");
  });
});
