import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CommandError, FieldError, PaymentInput } from "../api/types";
import { ANA, BEN, GCASH, HOME_CREDIT, WALLET } from "../test-helpers";
import { PaymentForm } from "./PaymentForm";

const TODAY = "2026-12-24";

function renderForm(props: Partial<Parameters<typeof PaymentForm>[0]> = {}) {
  const onSave = vi.fn(async (_: PaymentInput): Promise<CommandError | null> => null);
  render(
    <PaymentForm
      loan={HOME_CREDIT}
      accounts={[WALLET, GCASH]}
      openedOn={TODAY}
      onSave={onSave}
      onGoToAccounts={() => {}}
      {...props}
    />,
  );
  return { onSave };
}

function refuseWith(...fields: FieldError[]) {
  return async (): Promise<CommandError> => ({ kind: "validation", fields });
}

const amount = () => screen.queryByRole("textbox", { name: "Amount" });
const account = (name: string) => screen.getByRole("combobox", { name });
const date = (label: string) => screen.getByLabelText<HTMLInputElement>(new RegExp(`^${label}`));
const save = () => userEvent.click(screen.getByRole("button", { name: "Save payment" }));

describe("PaymentForm for a loan with scheduled payments", () => {
  it("shows which payment it is, its amount, and its due date, without a field for them", async () => {
    const { onSave } = renderForm();

    expect(screen.getByText("Home Credit · 4 of 12")).toBeVisible();
    expect(screen.getByText("₱1,500.00 due Jan 15, 2027")).toBeVisible();
    expect(amount()).not.toBeInTheDocument();
    expect(account("From what account")).toHaveValue("");
    expect(account("From what account")).toBeRequired();
    expect(date("Date paid")).toHaveValue(TODAY);
    expect(date("Date paid")).toBeRequired();
    await userEvent.selectOptions(account("From what account"), "GCash (₱900.00)");
    await userEvent.clear(date("Date paid"));
    await userEvent.type(date("Date paid"), "2026-12-20");
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      amount: "",
      accountId: GCASH.id,
      date: "2026-12-20",
      shownLeftCentavos: 1_350_000,
    });
  });

  it("chooses the only account there is", async () => {
    const { onSave } = renderForm({ accounts: [GCASH] });
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ accountId: GCASH.id }),
    );
  });

  it("shows each message beside its field, until that changes", async () => {
    renderForm({
      onSave: refuseWith(
        { field: "account", message: "Choose an account." },
        { field: "date", message: "Enter a date that exists." },
      ),
    });
    await save();

    expect(await screen.findAllByRole("alert")).toHaveLength(2);
    expect(account("From what account")).toHaveFocus();
    expect(account("From what account")).toHaveAccessibleDescription("Choose an account.");
    expect(date("Date paid")).toHaveAccessibleDescription("Enter a date that exists.");
    await userEvent.selectOptions(account("From what account"), "Wallet (₱200.00)");
    await userEvent.clear(date("Date paid"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains an empty account at once", () => {
    renderForm({
      accounts: [{ ...GCASH, balanceCentavos: 0, emptyMessage: "This account is empty." }],
    });

    expect(account("From what account")).toHaveAccessibleDescription("This account is empty.");
  });

  it("says that the loan has changed since it was opened", async () => {
    renderForm({
      onSave: async () => ({ kind: "notFound", message: "This loan has changed." }),
    });
    await save();

    expect(await screen.findByRole("alert")).toHaveTextContent("Not saved. This loan has changed.");
  });

  it("only leads to the Accounts page when there are no accounts", async () => {
    const onGoToAccounts = vi.fn();
    renderForm({ accounts: [], onGoToAccounts });

    expect(
      screen.getByText("You need an account first. Add one on the Accounts page."),
    ).toBeVisible();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save payment" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Go to Accounts" }));
    expect(onGoToAccounts).toHaveBeenCalledOnce();
  });
});

describe("PaymentForm for a loan without scheduled payments", () => {
  it("shows what is left above an empty amount, and starts with the account of the loan", async () => {
    const { onSave } = renderForm({ loan: ANA });

    expect(screen.getByText("Ana")).toBeVisible();
    expect(screen.getByText("₱2,000.00 left")).toBeVisible();
    expect(amount()).toHaveValue("");
    expect(amount()).toBeRequired();
    expect(account("From what account")).toHaveDisplayValue("GCash (₱900.00)");
    await userEvent.type(amount() as HTMLElement, "250.5");
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      amount: "250.5",
      accountId: GCASH.id,
      date: TODAY,
      shownLeftCentavos: 200_000,
    });
  });

  it.each(["amount", "balance"] as const)("shows a message about the %s beside the amount", async (field) => {
    renderForm({ loan: ANA, onSave: refuseWith({ field, message: "Enter less." }) });
    await save();

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter less.");
    expect(amount()).toHaveFocus();
    await userEvent.type(amount() as HTMLElement, "5");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("asks where the money went when it is for a lent loan, which can be an empty account", () => {
    renderForm({
      loan: BEN,
      accounts: [{ ...WALLET, balanceCentavos: 0, emptyMessage: "This account is empty." }],
    });

    expect(screen.getByText("₱500.00 left")).toBeVisible();
    expect(account("To what account")).toBeValid();
    expect(date("Date received")).toHaveValue(TODAY);
  });
});
