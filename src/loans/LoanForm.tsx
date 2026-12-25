import { type Ref, useId, useRef, useState } from "react";
import { AccountField, findOnlyAccountId, keepExisting } from "../accounts/AccountField";
import { AccountNeeded } from "../accounts/AccountNeeded";
import type {
  Account,
  CommandError,
  Field,
  Interval,
  Loan,
  LoanInput,
  LoanKind,
  LoanPreview,
} from "../api/types";
import { AmountField } from "../components/AmountField";
import { ChoiceSwitch } from "../components/ChoiceSwitch";
import { DateField, type DateFieldHandle } from "../components/DateField";
import { Form } from "../components/Form";
import { SelectField } from "../components/SelectField";
import { TextField } from "../components/TextField";
import { type FormHandle, useForm } from "../components/use-form";
import { formatAmount, formatPesos } from "../format/peso";
import { INTERVAL_LABELS } from "./describe-loan";
import { useLoanPreview } from "./use-loan-preview";

const KIND_CHOICES = [
  { key: "installment", label: "Installment loan" },
  { key: "personal", label: "Personal loan" },
] as const;

const DIRECTION_CHOICES = [
  { key: "borrowed", label: "I borrowed" },
  { key: "lent", label: "I lent" },
] as const;

const INTERVAL_OPTIONS = Object.entries(INTERVAL_LABELS).map(([key, label]) => ({ key, label }));

/** What the fields are called that every kind has. */
const NAME_LABELS: Record<LoanKind, string> = {
  installment: "Store or lender",
  borrowed: "Who from",
  lent: "Who to",
};

/** The earliest date that a loan can have. */
const FIRST_DATE = "1900-01-01";

/**
 * Everything that was entered, also in fields that the chosen kind does not have, so that it is still there
 * when the kind is changed back.
 */
interface FormValues {
  name: string;
  bill: string;
  amount: string;
  accountId: number | null;
  paymentCount: string;
  interval: Interval;
  paidBeforeCount: string;
  /** What the two date fields showed when they last changed. The fields hold their own. */
  date: string;
  nextDueDate: string;
}

/** Without the account and date, which depend on when the form is opened. */
const NEW_VALUES: Omit<FormValues, "accountId" | "date"> = {
  name: "",
  bill: "",
  amount: "",
  paymentCount: "",
  interval: "monthly",
  paidBeforeCount: "0",
  nextDueDate: "",
};

interface LoanFormProps {
  /** The loan to edit, or none for a new one. When it has payments, only its name can be changed. */
  loan?: Loan;
  accounts: Account[];
  /** The day on which the form was opened, as `YYYY-MM-DD`. */
  openedOn: string;
  kind: LoanKind;
  onChangeKind: (kind: LoanKind) => void;
  /** Whether a borrowed loan has scheduled payments. */
  isScheduled: boolean;
  /** The ID for the text that says why only the name can be changed. */
  reasonId: string;
  /** Saves the values, and returns the error if that fails. */
  onSave: (input: LoanInput) => Promise<CommandError | null>;
  /** Opens the page where accounts can be added. */
  onGoToAccounts: () => void;
  onCancel?: () => void;
  ref?: Ref<FormHandle>;
}

/** The form for a new or saved loan. The dialog around it has the switch for scheduled payments. */
export function LoanForm({
  loan,
  accounts,
  openedOn,
  kind,
  onChangeKind,
  isScheduled,
  reasonId,
  onSave,
  onGoToAccounts,
  onCancel,
  ref,
}: LoanFormProps) {
  const [startValues] = useState<FormValues>(() =>
    loan
      ? readLoan(loan, openedOn)
      : { ...NEW_VALUES, accountId: findOnlyAccountId(accounts), date: openedOn },
  );
  const [startInput] = useState(() => createInput(startValues, { kind, isScheduled, openedOn }));
  const [values, setValues] = useState(startValues);
  const date = useRef<DateFieldHandle>(null);
  const nextDueDate = useRef<DateFieldHandle>(null);
  const amountsId = useId();

  const accountId = keepExisting(accounts, values.accountId);
  const isInstallment = kind === "installment";
  const hasSchedule = isInstallment || (kind === "borrowed" && isScheduled);
  const needsAccount = !isInstallment && accounts.length === 0;

  const readDates = () => ({
    date: date.current?.read() ?? values.date,
    nextDueDate: nextDueDate.current?.read() ?? values.nextDueDate,
  });
  const readInput = (dates: Partial<FormValues> = {}) =>
    createInput({ ...values, accountId, ...dates }, { kind, isScheduled, openedOn });
  const form = useForm<LoanInput>({
    startInput,
    readInput: () => readInput(readDates()),
    onSave,
    discardMessage: loan
      ? "The loan will stay as it was before you opened it."
      : "The new loan will not be saved.",
    ref,
  });
  const { fieldMessages } = form;
  const preview = useLoanPreview(readInput());

  const changesBalance =
    loan && values.date === loan.date ? loan.changedBalance : values.date === openedOn;
  // The money that a saved loan took from its account can be used for it again
  const hasTakenMoney = loan?.changedBalance === true && accountId === loan.accountId;
  const emptyMessage =
    kind === "lent" && changesBalance && !hasTakenMoney
      ? accounts.find(({ id }) => id === accountId)?.emptyMessage
      : null;

  function changeValues(changes: Partial<FormValues>, ...fields: Field[]) {
    setValues((current) => ({ ...current, ...changes }));
    form.clearFieldMessages(...fields);
  }

  /** Takes the messages away that are about fields or rules that the new kind does not have. */
  function changeKind(newKind: LoanKind) {
    form.clearFieldMessages("balance");
    if (isInstallment !== (newKind === "installment")) {
      form.clearFieldMessages("amount", "account", "date", "paidBeforeCount", "nextDueDate");
    }
    if (newKind === "lent" || (newKind === "borrowed" && !isScheduled)) {
      form.clearFieldMessages("paymentCount");
    }
    if (newKind === "borrowed" && accountId !== null) {
      // Money that comes in needs none in the account
      form.clearFieldMessages("account");
    }
    onChangeKind(newKind);
  }

  const nameField = (
    <TextField
      label={NAME_LABELS[kind]}
      required
      value={values.name}
      onChange={(name) => changeValues({ name }, "name")}
      error={fieldMessages.name}
    />
  );
  const amountMessages = {
    onPasteRefused: (message: string) => form.showFieldMessage("amount", message),
    error: fieldMessages.amount ?? fieldMessages.balance,
  };
  const paymentCountField = (
    <TextField
      label={isInstallment ? "Total payments" : "Number of payments"}
      required
      isNumber
      descriptionId={amountsId}
      value={values.paymentCount}
      // Payments already made have to be less, so changing either can solve that
      onChange={(paymentCount) =>
        changeValues({ paymentCount }, "paymentCount", "paidBeforeCount", "amount")
      }
      error={fieldMessages.paymentCount}
    />
  );
  const intervalField = (
    <SelectField
      label={isInstallment ? "Interval" : "How often"}
      required
      options={INTERVAL_OPTIONS}
      value={values.interval}
      onChange={(interval) =>
        changeValues({ interval: interval as Interval }, "nextDueDate", "date")
      }
    />
  );

  if (loan?.hasPayments) {
    return (
      <Form state={form} saveLabel="Save changes" onCancel={onCancel}>
        <p id={reasonId}>
          Only the name can be changed, because this loan has payments. Delete them first to change
          anything else.
        </p>
        {nameField}
      </Form>
    );
  }

  const saveLabel = loan ? "Save changes" : "Save loan";
  return (
    <Form state={form} saveLabel={needsAccount ? undefined : saveLabel} onCancel={onCancel}>
      {!loan && (
        <ChoiceSwitch
          label="Kind of loan"
          required
          choices={KIND_CHOICES}
          value={isInstallment ? "installment" : "personal"}
          onChange={(choice) => changeKind(choice === "personal" ? "borrowed" : choice)}
        />
      )}
      {!loan && !isInstallment && (
        <ChoiceSwitch
          label="Did you borrow or lend?"
          required
          choices={DIRECTION_CHOICES}
          value={kind}
          onChange={changeKind}
        />
      )}
      {isInstallment && (
        <>
          {nameField}
          <AmountField
            label="Bill"
            required
            hint="What you pay each time."
            value={values.bill}
            onChange={(bill) => changeValues({ bill }, "amount")}
            {...amountMessages}
          />
          {paymentCountField}
          <TextField
            label="Payments already made"
            required
            isNumber
            hint="Before you added this loan. They change no balance."
            value={values.paidBeforeCount}
            onChange={(paidBeforeCount) => changeValues({ paidBeforeCount }, "paidBeforeCount")}
            error={fieldMessages.paidBeforeCount}
          />
          <DateField
            ref={nextDueDate}
            label="Next payment due"
            required
            initialValue={values.nextDueDate}
            onChange={() => changeValues(readDates(), "nextDueDate")}
            error={fieldMessages.nextDueDate}
          />
          {intervalField}
        </>
      )}
      {needsAccount && <AccountNeeded onGoToAccounts={onGoToAccounts} />}
      {!isInstallment && !needsAccount && (
        <>
          <AmountField
            label="Amount"
            required
            hint="If a part was already paid back, enter only what is left."
            value={values.amount}
            onChange={(amount) => changeValues({ amount }, "amount", "balance")}
            {...amountMessages}
          />
          {nameField}
          <AccountField
            label={kind === "lent" ? "From what account" : "To what account"}
            accounts={accounts}
            accountId={accountId}
            onChange={(chosen) => changeValues({ accountId: chosen }, "account", "balance")}
            error={emptyMessage ?? fieldMessages.account}
          />
          <DateField
            ref={date}
            label={kind === "lent" ? "Date lent" : "Date borrowed"}
            required
            initialValue={values.date}
            onChange={() => changeValues(readDates(), "date", "balance")}
            error={fieldMessages.date}
          />
        </>
      )}
      {/* The element stays, because screen readers only announce changes inside one that they already know */}
      <BalanceNote text={needsAccount ? null : describeBalanceChange(kind, values.date, openedOn, loan)} />
      {!isInstallment && !needsAccount && hasSchedule && (
        <>
          {paymentCountField}
          {intervalField}
        </>
      )}
      {hasSchedule && !needsAccount && (
        // Its two lines stay when there is nothing to say, so that the buttons below do not move
        <div id={amountsId} className="min-h-12 tabular-nums">
          {preview && <LoanAmounts preview={preview} />}
        </div>
      )}
    </Form>
  );
}

function BalanceNote({ text }: { text: string | null }) {
  return (
    <p aria-live="polite" className={text === null ? "sr-only" : "text-sm text-faded"}>
      {text}
    </p>
  );
}

function LoanAmounts({ preview }: { preview: LoanPreview }) {
  const { totalCentavos, paymentCentavos, lastPaymentCentavos } = preview;
  return (
    <>
      {totalCentavos !== null && (
        <p className="wrap-anywhere">{`Total: ${formatPesos(totalCentavos)}`}</p>
      )}
      {paymentCentavos !== null && (
        <p className="wrap-anywhere text-faded">
          {`${formatPesos(paymentCentavos)} each payment`}
          {lastPaymentCentavos !== null && `, and ${formatPesos(lastPaymentCentavos)} for the last`}
        </p>
      )}
    </>
  );
}

/**
 * What saving does to the balance of the account. Nothing to say without a valid date, or for the one that a
 * saved loan already has.
 */
function describeBalanceChange(
  kind: LoanKind,
  date: string,
  openedOn: string,
  loan: Loan | undefined,
): string | null {
  if (kind === "installment" || date < FIRST_DATE || date > openedOn || date === loan?.date) {
    return null;
  }
  if (loan?.changedBalance) {
    return date === openedOn
      ? "This loan has already changed the balance, and that stays."
      : "This loan is not from today, so what it changed in the balance will be undone.";
  }
  if (date !== openedOn) {
    return "This loan is not from today, so the balance of the account will not change.";
  }
  const change = kind === "lent" ? "taken from" : "added to";
  return `This loan is from today, so its amount will be ${change} the balance of the account.`;
}

/** Shows a saved loan as it would have been entered. */
function readLoan(loan: Loan, openedOn: string): FormValues {
  const amount = formatAmount(loan.amountCentavos);
  const isInstallment = loan.kind === "installment";
  return {
    name: loan.name,
    bill: isInstallment ? amount : "",
    amount: isInstallment ? "" : amount,
    accountId: loan.accountId,
    paymentCount: loan.paymentCount === null ? "" : String(loan.paymentCount),
    interval: loan.interval ?? "monthly",
    paidBeforeCount: String(loan.paidBeforeCount),
    date: loan.date ?? openedOn,
    nextDueDate: loan.nextDueDate ?? "",
  };
}

/** What is saved. Fields that the kind does not have are as in a new form. */
function createInput(
  values: FormValues,
  { kind, isScheduled, openedOn }: Pick<LoanInput, "kind" | "isScheduled" | "openedOn">,
): LoanInput {
  const isInstallment = kind === "installment";
  const isBorrowedWithSchedule = kind === "borrowed" && isScheduled;
  const hasSchedule = isInstallment || isBorrowedWithSchedule;
  return {
    kind,
    name: values.name,
    amount: isInstallment ? values.bill : values.amount,
    accountId: isInstallment ? null : values.accountId,
    date: isInstallment ? "" : values.date,
    isScheduled: isBorrowedWithSchedule,
    paymentCount: hasSchedule ? values.paymentCount : "",
    interval: hasSchedule ? values.interval : "monthly",
    paidBeforeCount: isInstallment ? values.paidBeforeCount : "0",
    nextDueDate: isInstallment ? values.nextDueDate : "",
    openedOn,
  };
}
