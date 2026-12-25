import { type Ref, useRef, useState } from "react";
import { AccountField, findOnlyAccountId, keepExisting } from "../accounts/AccountField";
import { AccountNeeded } from "../accounts/AccountNeeded";
import type { Account, CommandError, Loan, PaymentInput } from "../api/types";
import { AmountField } from "../components/AmountField";
import { DateField, type DateFieldHandle } from "../components/DateField";
import { ErrorMessage } from "../components/ErrorMessage";
import { Form } from "../components/Form";
import { type FormHandle, useForm } from "../components/use-form";
import { formatDate } from "../format/date-time";
import { formatPesos } from "../format/peso";
import { describeLeft } from "./describe-loan";

interface PaymentFormProps {
  loan: Loan;
  accounts: Account[];
  /** The day on which the form was opened, as `YYYY-MM-DD`. */
  openedOn: string;
  /** The ID of what says which payment it is. */
  summaryId?: string;
  /** Saves the values, and returns the error if that fails. */
  onSave: (input: PaymentInput) => Promise<CommandError | null>;
  /** Opens the page where accounts can be added. */
  onGoToAccounts: () => void;
  onCancel?: () => void;
  ref?: Ref<FormHandle>;
}

/** The form for a payment of a loan, or for a part of a lent one that was paid back. */
export function PaymentForm({
  loan,
  accounts,
  openedOn,
  summaryId,
  onSave,
  onGoToAccounts,
  onCancel,
  ref,
}: PaymentFormProps) {
  const [startInput] = useState<PaymentInput>(() => ({
    amount: "",
    accountId: loan.accountId ?? findOnlyAccountId(accounts),
    date: openedOn,
    shownLeftCentavos: loan.leftCentavos,
  }));
  const [values, setValues] = useState(startInput);
  const date = useRef<DateFieldHandle>(null);
  const accountId = keepExisting(accounts, values.accountId);
  const needsAccount = accounts.length === 0;
  const isLent = loan.kind === "lent";
  const { nextDueDate, nextPaymentCentavos } = loan;

  const form = useForm<PaymentInput>({
    startInput,
    readInput: () => ({ ...values, accountId, date: date.current?.read() ?? values.date }),
    onSave,
    discardMessage: "The payment will not be saved.",
    ref,
  });
  const { fieldMessages } = form;
  const amountMessage = fieldMessages.amount ?? fieldMessages.balance;
  const emptyMessage = isLent ? null : accounts.find(({ id }) => id === accountId)?.emptyMessage;

  return (
    <Form state={form} saveLabel={needsAccount ? undefined : "Save payment"} onCancel={onCancel}>
      <div id={summaryId} className="wrap-anywhere tabular-nums">
        <p className="font-medium">
          {loan.name}
          {loan.paymentCount !== null && ` · ${(loan.paidCount ?? 0) + 1} of ${loan.paymentCount}`}
        </p>
        <p>
          {nextDueDate !== null && nextPaymentCentavos !== null
            ? `${formatPesos(nextPaymentCentavos)} due ${formatDate(nextDueDate)}`
            : describeLeft(loan)}
        </p>
      </div>
      {needsAccount ? (
        <AccountNeeded onGoToAccounts={onGoToAccounts} />
      ) : (
        <>
          {loan.paymentCount === null && (
            <AmountField
              label="Amount"
              required
              value={values.amount}
              onChange={(amount) => {
                setValues({ ...values, amount });
                form.clearFieldMessages("amount", "balance");
              }}
              onPasteRefused={(message) => form.showFieldMessage("amount", message)}
              error={amountMessage}
            />
          )}
          <AccountField
            label={isLent ? "To what account" : "From what account"}
            accounts={accounts}
            accountId={accountId}
            onChange={(chosen) => {
              setValues({ ...values, accountId: chosen });
              form.clearFieldMessages("account", "balance");
            }}
            error={
              emptyMessage ??
              fieldMessages.account ??
              // With a fixed amount, only another account can have enough
              (loan.paymentCount === null ? undefined : fieldMessages.balance)
            }
          />
          <DateField
            ref={date}
            label={isLent ? "Date received" : "Date paid"}
            required
            initialValue={openedOn}
            onChange={() => form.clearFieldMessages("date")}
            error={fieldMessages.date}
          />
          {loan.paymentCount !== null && fieldMessages.amount !== undefined && (
            <ErrorMessage>{fieldMessages.amount}</ErrorMessage>
          )}
        </>
      )}
    </Form>
  );
}
