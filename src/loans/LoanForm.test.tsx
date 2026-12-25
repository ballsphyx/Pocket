import { clearMocks } from "@tauri-apps/api/mocks";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockCommands } from "../api/mock-commands";
import type { CommandError, FieldError, Loan, LoanInput, LoanPreview } from "../api/types";
import { ANA, BEN, GCASH, HOME_CREDIT, makeEmpty, WALLET } from "../test-helpers";
import { LoanFormDialog } from "./LoanFormDialog";

const TODAY = "2026-12-24";
const NEW_INSTALLMENT: LoanInput = {
  kind: "installment",
  name: "",
  amount: "",
  accountId: null,
  date: "",
  isScheduled: false,
  paymentCount: "",
  interval: "monthly",
  paidBeforeCount: "0",
  nextDueDate: "",
  openedOn: TODAY,
};
const NEW_BORROWED: LoanInput = { ...NEW_INSTALLMENT, kind: "borrowed", date: TODAY };

const FROM_TODAY_BORROWED =
  "This loan is from today, so its amount will be added to the balance of the account.";
const FROM_TODAY_LENT =
  "This loan is from today, so its amount will be taken from the balance of the account.";
const EARLIER = "This loan is not from today, so the balance of the account will not change.";
const PAID_BACK_HINT = "If a part was already paid back, enter only what is left.";

const previewLoan = vi.fn<(args: Record<string, unknown>) => unknown>();

function answerPreview(preview: Partial<LoanPreview>) {
  previewLoan.mockReturnValue({
    totalCentavos: null,
    paymentCentavos: null,
    lastPaymentCentavos: null,
    ...preview,
  });
}

beforeEach(() => {
  previewLoan.mockReset();
  answerPreview({});
  mockCommands({ preview_loan: previewLoan });
});
afterEach(clearMocks);

/** The form is tested in its dialog, which has the switch for scheduled payments. */
function renderForm(props: Partial<Parameters<typeof LoanFormDialog>[0]> = {}) {
  const onSave = vi.fn(async (_: LoanInput): Promise<CommandError | null> => null);
  render(
    <LoanFormDialog
      accounts={[WALLET, GCASH]}
      openedOn={TODAY}
      onSave={onSave}
      onGoToAccounts={() => {}}
      onClose={() => {}}
      fallbackFocus={{ current: null }}
      {...props}
    />,
  );
  return { onSave };
}

function refuseWith(...fields: FieldError[]) {
  return async (): Promise<CommandError> => ({ kind: "validation", fields });
}

const textField = (name: string) => screen.getByRole("textbox", { name });
const dropdown = (name: string) => screen.getByRole("combobox", { name });
const dateField = (label: string) =>
  screen.getByLabelText<HTMLInputElement>(new RegExp(`^${label}`));
const choose = (name: string) => userEvent.click(screen.getByRole("radio", { name }));
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const save = () => press("Save loan");
const scheduleSwitch = () => screen.queryByRole("switch", { name: "Scheduled payments" });

async function setDate(label: string, value: string) {
  await userEvent.clear(dateField(label));
  if (value !== "") {
    await userEvent.type(dateField(label), value);
  }
}

async function chooseBorrowed({ isScheduled = false } = {}) {
  await choose("Personal loan");
  if (isScheduled) {
    await userEvent.click(scheduleSwitch() as HTMLElement);
  }
}

async function chooseLent() {
  await choose("Personal loan");
  await choose("I lent");
}

/** The labels of the fields, without those of the kind, in the order shown. */
function listFields() {
  const form = document.querySelector("form") as HTMLFormElement;
  return [...form.querySelectorAll('label:not(:has(input[type="radio"]))')].map((label) =>
    label.textContent?.replace(" (required)", ""),
  );
}

describe("LoanForm for an installment loan", () => {
  it("starts with it, no payments already made, every month, and nothing else", async () => {
    const { onSave } = renderForm();

    expect(screen.getByRole("radio", { name: "Installment loan" })).toBeChecked();
    expect(listFields()).toEqual([
      "Store or lender",
      "Bill",
      "Total payments",
      "Payments already made",
      "Next payment due",
      "Interval",
    ]);
    expect(dropdown("Interval")).toHaveDisplayValue("Monthly");
    expect(scheduleSwitch()).not.toBeInTheDocument();
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith(NEW_INSTALLMENT);
  });

  it("marks everything as required and explains what is not obvious", () => {
    renderForm();

    for (const field of [
      textField("Store or lender"),
      textField("Bill"),
      textField("Total payments"),
      textField("Payments already made"),
      dateField("Next payment due"),
      dropdown("Interval"),
    ]) {
      expect(field).toBeRequired();
    }
    expect(textField("Bill")).toHaveAccessibleDescription("What you pay each time.");
    expect(textField("Payments already made")).toHaveAccessibleDescription(
      "Before you added this loan. They change no balance.",
    );
    for (const name of ["Total payments", "Payments already made"]) {
      expect(textField(name)).toHaveAttribute("inputmode", "numeric");
    }
  });

  it("offers every interval", () => {
    renderForm();

    const options = within(dropdown("Interval")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "Daily",
      "Weekly",
      "Monthly",
      "Yearly",
    ]);
  });

  it("saves what was entered, with the day on which it was opened", async () => {
    const { onSave } = renderForm();
    await userEvent.type(textField("Store or lender"), "Home Credit");
    await userEvent.type(textField("Bill"), "1500");
    await userEvent.type(textField("Total payments"), "12");
    await userEvent.clear(textField("Payments already made"));
    await userEvent.type(textField("Payments already made"), "3");
    await setDate("Next payment due", "2027-01-15");
    await userEvent.selectOptions(dropdown("Interval"), "Weekly");
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      ...NEW_INSTALLMENT,
      name: "Home Credit",
      amount: "1,500",
      paymentCount: "12",
      paidBeforeCount: "3",
      nextDueDate: "2027-01-15",
      interval: "weekly",
    });
  });

  it("saves once when it is submitted again and again", async () => {
    const onSave = vi.fn(() => new Promise<null>(() => {}));
    renderForm({ onSave });

    await save();
    await save();
    await userEvent.type(textField("Store or lender"), "{Enter}");

    expect(onSave).toHaveBeenCalledOnce();
  });

  it("shows the total and the amount of each payment, which also describe their number", async () => {
    answerPreview({ totalCentavos: 1_800_000, paymentCentavos: 150_000 });
    renderForm();

    expect(await screen.findByText("Total: ₱18,000.00")).toBeVisible();
    expect(screen.getByText("₱1,500.00 each payment")).toBeVisible();
    expect(textField("Total payments")).toHaveAccessibleDescription(
      "Total: ₱18,000.00 ₱1,500.00 each payment",
    );
  });

  it("shows no amounts until they can be calculated", async () => {
    renderForm();
    await userEvent.type(textField("Bill"), "5");

    expect(previewLoan).toHaveBeenLastCalledWith({ input: { ...NEW_INSTALLMENT, amount: "5" } });
    expect(screen.queryByText(/Total: |each payment/)).not.toBeInTheDocument();
  });

  it("ignores a late answer for older values", async () => {
    const answers: ((preview: LoanPreview) => void)[] = [];
    previewLoan.mockImplementation(
      () => new Promise<LoanPreview>((resolve) => answers.push(resolve)),
    );
    renderForm();
    await userEvent.type(textField("Bill"), "5");
    const [first, second] = answers;

    await act(async () =>
      second?.({ totalCentavos: 6_000, paymentCentavos: 500, lastPaymentCentavos: null }),
    );
    await act(async () =>
      first?.({ totalCentavos: 100, paymentCentavos: 100, lastPaymentCentavos: null }),
    );

    expect(screen.getByText("Total: ₱60.00")).toBeVisible();
  });

  it("shows each message beside its field, and moves to the first one", async () => {
    renderForm({
      onSave: refuseWith(
        { field: "name", message: "Enter a name." },
        { field: "amount", message: "Enter an amount." },
        { field: "paymentCount", message: "Enter a whole number from 1 to 3,650." },
        { field: "paidBeforeCount", message: "Enter less than the total payments." },
        { field: "nextDueDate", message: "Enter a date that exists." },
      ),
    });
    await save();

    expect(await screen.findAllByRole("alert")).toHaveLength(5);
    expect(textField("Store or lender")).toHaveFocus();
    expect(textField("Store or lender")).toHaveAccessibleDescription("Enter a name.");
    expect(textField("Bill")).toHaveAccessibleDescription(/Enter an amount\.$/);
    expect(textField("Total payments")).toHaveAccessibleDescription(
      /^Enter a whole number from 1 to 3,650\./,
    );
    expect(textField("Payments already made")).toHaveAccessibleDescription(
      /Enter less than the total payments\.$/,
    );
    expect(dateField("Next payment due")).toHaveAccessibleDescription("Enter a date that exists.");
  });

  it("takes a message away when its field changes", async () => {
    renderForm({
      onSave: refuseWith(
        { field: "name", message: "Enter a name." },
        { field: "nextDueDate", message: "Enter a date that exists." },
      ),
    });
    await save();
    await screen.findAllByRole("alert");

    await userEvent.type(textField("Store or lender"), "H");
    expect(textField("Store or lender")).toBeValid();
    expect(dateField("Next payment due")).toBeInvalid();
    await setDate("Next payment due", "2027-01-15");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("LoanForm for a personal loan", () => {
  it("starts with borrowing today, without a schedule", async () => {
    const { onSave } = renderForm();
    await choose("Personal loan");

    expect(screen.getByRole("radio", { name: "I borrowed" })).toBeChecked();
    expect(screen.getByRole("radiogroup", { name: "Kind of loan" })).toBeRequired();
    expect(screen.getByRole("radiogroup", { name: "Did you borrow or lend?" })).toBeRequired();
    expect(listFields()).toEqual(["Amount", "Who from", "To what account", "Date borrowed"]);
    expect(dateField("Date borrowed")).toHaveValue(TODAY);
    expect(scheduleSwitch()).not.toBeChecked();
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith(NEW_BORROWED);
  });

  it("chooses the only account there is", async () => {
    const { onSave } = renderForm({ accounts: [WALLET] });
    await choose("Personal loan");
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...NEW_BORROWED, accountId: WALLET.id });
  });

  it("asks who the money was lent to and where it came from", async () => {
    const { onSave } = renderForm();
    await chooseLent();

    expect(listFields()).toEqual(["Amount", "Who to", "From what account", "Date lent"]);
    expect(scheduleSwitch()).not.toBeInTheDocument();
    await userEvent.type(textField("Amount"), "500");
    await userEvent.type(textField("Who to"), "Ben");
    await userEvent.selectOptions(dropdown("From what account"), "Wallet (₱200.00)");
    await setDate("Date lent", "2026-12-20");
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      ...NEW_BORROWED,
      kind: "lent",
      name: "Ben",
      amount: "500",
      accountId: WALLET.id,
      date: "2026-12-20",
    });
  });

  it("says that only what is left is entered", async () => {
    renderForm();
    await chooseBorrowed();
    expect(textField("Amount")).toHaveAccessibleDescription(PAID_BACK_HINT);

    await choose("I lent");
    expect(textField("Amount")).toHaveAccessibleDescription(PAID_BACK_HINT);
  });

  it("shows the fields of the schedule only while it is on, with focus staying on the switch", async () => {
    const { onSave } = renderForm();
    await chooseBorrowed({ isScheduled: true });

    expect(scheduleSwitch()).toBeChecked();
    expect(scheduleSwitch()).toHaveFocus();
    expect(listFields().slice(-2)).toEqual(["Number of payments", "How often"]);
    expect(dropdown("How often")).toHaveDisplayValue("Monthly");
    expect(
      screen.getByText("Now also asks for the number of payments and how often."),
    ).toHaveAttribute("aria-live", "polite");
    await userEvent.type(textField("Number of payments"), "3");
    await userEvent.selectOptions(dropdown("How often"), "Daily");
    await save();
    expect(onSave).toHaveBeenLastCalledWith({
      ...NEW_BORROWED,
      isScheduled: true,
      paymentCount: "3",
      interval: "daily",
    });

    await userEvent.click(scheduleSwitch() as HTMLElement);
    expect(listFields()).toHaveLength(4);
    expect(
      screen.getByText("No longer asks for the number of payments and how often."),
    ).toBeInTheDocument();
    await save();
    expect(onSave).toHaveBeenLastCalledWith(NEW_BORROWED);
  });

  it("shows the amounts of a schedule, with the last one when it differs", async () => {
    answerPreview({
      totalCentavos: 100_000,
      paymentCentavos: 33_333,
      lastPaymentCentavos: 33_334,
    });
    renderForm();
    await chooseBorrowed();
    // Without a schedule, the total only repeats the amount
    expect(screen.queryByText(/Total: /)).not.toBeInTheDocument();

    await userEvent.click(scheduleSwitch() as HTMLElement);

    expect(await screen.findByText("Total: ₱1,000.00")).toBeVisible();
    expect(screen.getByText("₱333.33 each payment, and ₱333.34 for the last")).toBeVisible();
  });

  it("keeps what both kinds have when the kind changes", async () => {
    const { onSave } = renderForm();
    await userEvent.type(textField("Store or lender"), "Ana");
    await userEvent.type(textField("Total payments"), "3");
    await userEvent.selectOptions(dropdown("Interval"), "Yearly");
    await chooseBorrowed({ isScheduled: true });

    expect(screen.getByRole("radio", { name: "Personal loan" })).toBeChecked();
    expect(textField("Who from")).toHaveValue("Ana");
    expect(textField("Number of payments")).toHaveValue("3");
    expect(dropdown("How often")).toHaveDisplayValue("Yearly");
    await userEvent.type(textField("Amount"), "3000");
    await userEvent.selectOptions(dropdown("To what account"), "GCash (₱900.00)");
    await setDate("Date borrowed", "2026-12-20");

    await choose("I lent");
    expect(screen.getByRole("radio", { name: "I lent" })).toHaveFocus();
    expect(textField("Amount")).toHaveValue("3,000");
    expect(textField("Who to")).toHaveValue("Ana");
    expect(dropdown("From what account")).toHaveDisplayValue("GCash (₱900.00)");
    expect(dateField("Date lent")).toHaveValue("2026-12-20");

    await choose("Installment loan");
    expect(textField("Store or lender")).toHaveValue("Ana");
    expect(textField("Total payments")).toHaveValue("3");
    expect(dropdown("Interval")).toHaveDisplayValue("Yearly");
    await save();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      ...NEW_INSTALLMENT,
      name: "Ana",
      paymentCount: "3",
      interval: "yearly",
    });
  });

  it("takes the messages of fields away that the other kind does not have", async () => {
    renderForm({
      onSave: refuseWith(
        { field: "name", message: "Enter a name." },
        { field: "amount", message: "Enter an amount." },
        { field: "nextDueDate", message: "Enter a date that exists." },
      ),
    });
    await save();
    await screen.findAllByRole("alert");

    await chooseBorrowed();

    expect(textField("Who from")).toHaveAccessibleDescription("Enter a name.");
    // It is empty, which the browser alone would call invalid
    expect(textField("Amount")).toHaveAttribute("aria-invalid", "false");
    expect(dateField("Date borrowed")).toBeValid();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("shows too little money beside the amount until something about it changes", async () => {
    renderForm({ onSave: refuseWith({ field: "balance", message: "This is more than it has." }) });
    await chooseLent();
    await save();

    expect(await screen.findByRole("alert")).toHaveTextContent("This is more than it has.");
    expect(textField("Amount")).toHaveFocus();
    await userEvent.selectOptions(dropdown("From what account"), "GCash (₱900.00)");
    expect(textField("Amount")).toHaveAttribute("aria-invalid", "false");
  });

  it("explains an empty account at once, but only where money leaves it", async () => {
    const empty = { ...GCASH, balanceCentavos: 0, emptyMessage: "This account is empty." };
    renderForm({ accounts: [empty] });
    await chooseLent();
    expect(dropdown("From what account")).toHaveAccessibleDescription("This account is empty.");

    await setDate("Date lent", "2026-12-20");
    expect(dropdown("From what account")).toBeValid();
    await setDate("Date lent", TODAY);
    await choose("I borrowed");
    expect(dropdown("To what account")).toBeValid();
  });

  describe("says what happens to the balance", () => {
    const note = () => screen.queryByText(/^This loan /);

    it("for a loan from today and an earlier one, as soon as that changes", async () => {
      renderForm();
      await chooseBorrowed();
      expect(note()).toHaveTextContent(FROM_TODAY_BORROWED);
      expect(note()).toHaveAttribute("aria-live", "polite");

      const region = note();
      await choose("I lent");
      expect(note()).toHaveTextContent(FROM_TODAY_LENT);
      await setDate("Date lent", "2026-12-23");
      expect(note()).toHaveTextContent(EARLIER);
      // Screen readers only announce changes in an element that they already know
      expect(note()).toBe(region);
      await choose("Installment loan");
      expect(note()).not.toBeInTheDocument();
      expect(region).toBeInTheDocument();
    });

    it.each(["", "2026-12-25", "1899-12-31"])("but not for the date %j", async (date) => {
      renderForm();
      await chooseBorrowed();
      await setDate("Date borrowed", date);

      expect(note()).not.toBeInTheDocument();
    });
  });

  it("leads to the Accounts page when there are no accounts", async () => {
    const onGoToAccounts = vi.fn();
    renderForm({ accounts: [], onGoToAccounts });
    // An installment loan needs none
    expect(screen.getByRole("button", { name: "Save loan" })).toBeVisible();

    await choose("Personal loan");

    expect(
      screen.getByText("You need an account first. Add one on the Accounts page."),
    ).toBeVisible();
    expect(listFields()).toEqual([]);
    expect(scheduleSwitch()).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save loan" })).not.toBeInTheDocument();
    await press("Go to Accounts");
    expect(onGoToAccounts).toHaveBeenCalledOnce();
  });
});

describe("LoanForm for a saved loan", () => {
  const CHANGE_KEPT = "This loan has already changed the balance, and that stays.";
  const CHANGE_UNDONE =
    "This loan is not from today, so what it changed in the balance will be undone.";
  const ONLY_NAME =
    "Only the name can be changed, because this loan has payments. Delete them first to change anything else.";
  const BORROWED: Loan = { ...ANA, paidCentavos: 0, leftCentavos: 300_000, hasPayments: false };
  const allNotes = () => screen.queryByText(/^This loan/)?.textContent ?? null;

  it("starts with everything about an installment loan, and saves what was changed", async () => {
    const { onSave } = renderForm({ loan: HOME_CREDIT });

    expect(screen.getByRole("dialog", { name: "Edit loan" })).toBeVisible();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(textField("Store or lender")).toHaveValue("Home Credit");
    expect(textField("Store or lender")).toHaveFocus();
    expect(textField("Bill")).toHaveValue("1,500.00");
    expect(textField("Total payments")).toHaveValue("12");
    expect(textField("Payments already made")).toHaveValue("3");
    expect(dateField("Next payment due")).toHaveValue("2027-01-15");
    expect(dropdown("Interval")).toHaveValue("monthly");

    await userEvent.clear(textField("Bill"));
    await userEvent.type(textField("Bill"), "2000");
    await press("Save changes");
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      ...NEW_INSTALLMENT,
      name: "Home Credit",
      amount: "2,000",
      paymentCount: "12",
      paidBeforeCount: "3",
      nextDueDate: "2027-01-15",
    });
  });

  it("starts with everything about a borrowed loan, whose schedule can be turned off", async () => {
    const loan: Loan = { ...BORROWED, paymentCount: 3, paidCount: 0, interval: "weekly" };
    const { onSave } = renderForm({ loan });

    expect(scheduleSwitch()).toBeChecked();
    expect(textField("Amount")).toHaveValue("3,000.00");
    expect(textField("Who from")).toHaveValue("Ana");
    expect(dropdown("To what account")).toHaveValue(String(GCASH.id));
    expect(dateField("Date borrowed")).toHaveValue("2026-12-20");
    expect(textField("Number of payments")).toHaveValue("3");
    expect(dropdown("How often")).toHaveValue("weekly");

    await userEvent.click(scheduleSwitch() as HTMLElement);
    await press("Save changes");
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      ...NEW_BORROWED,
      name: "Ana",
      amount: "3,000.00",
      accountId: GCASH.id,
      date: "2026-12-20",
    });
  });

  it("starts with everything about a lent loan, which has no switch", () => {
    renderForm({ loan: BEN });

    expect(listFields()).toEqual(["Amount", "Who to", "From what account", "Date lent"]);
    expect(scheduleSwitch()).not.toBeInTheDocument();
  });

  it.each([
    ["changed the balance", true, [null, CHANGE_KEPT, CHANGE_UNDONE, null]],
    ["did not change it", false, [null, FROM_TODAY_BORROWED, EARLIER, null]],
  ])("says what another date does when it %s", async (_, changedBalance, notes) => {
    renderForm({ loan: { ...BORROWED, changedBalance } });

    const found = [allNotes()];
    for (const date of [TODAY, "2026-12-19", ""]) {
      await setDate("Date borrowed", date);
      found.push(allNotes());
    }
    expect(found).toEqual(notes);
    await setDate("Date borrowed", "2026-12-20");
    expect(allNotes()).toBeNull();
  });

  it("does not call an account empty that has given the money already", async () => {
    const empty = makeEmpty(WALLET);
    renderForm({
      loan: { ...BEN, changedBalance: true },
      accounts: [empty, makeEmpty(GCASH)],
    });

    expect(screen.queryByText(empty.emptyMessage as string)).not.toBeInTheDocument();
    await userEvent.selectOptions(dropdown("From what account"), String(GCASH.id));
    expect(screen.getByText(empty.emptyMessage as string)).toBeVisible();
  });

  it("only asks for the name when it has payments, and says why", async () => {
    const { onSave } = renderForm({ loan: { ...ANA, paymentCount: 3, interval: "monthly" } });

    expect(listFields()).toEqual(["Who from"]);
    expect(screen.getByText(ONLY_NAME)).toBeVisible();
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(ONLY_NAME);
    expect(scheduleSwitch()).not.toBeInTheDocument();
    expect(allNotes()).toBeNull();

    await userEvent.type(textField("Who from"), " Cruz");
    await press("Save changes");
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ name: "Ana Cruz" });
  });
});
