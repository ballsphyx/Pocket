import type { RefObject } from "react";
import { findAccountName } from "../accounts/describe-account";
import type { Account, CommandError, LoanEntry } from "../api/types";
import { DeleteDialog } from "../components/DeleteDialog";
import { describeEntry } from "../entries/describe-entry";
import { formatDate } from "../format/date-time";
import { describeUndoneChange } from "./describe-loan";

interface DeletePaymentDialogProps {
  payment: LoanEntry;
  loanName: string;
  accounts: Account[];
  /** Deletes the payment, and returns the error if that fails. */
  onDelete: () => Promise<CommandError | null>;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

/** Asks before a payment of a loan is deleted, and says what that does to its account. */
export function DeletePaymentDialog({
  payment,
  loanName,
  accounts,
  onDelete,
  onClose,
  fallbackFocus,
}: DeletePaymentDialogProps) {
  const { entryType, amountCentavos, occurredAt } = payment;
  const accountName = findAccountName(accounts, payment.accountId);
  const undoneCentavos = entryType === "repayment" ? -amountCentavos : amountCentavos;
  const [day = ""] = occurredAt.split("T");

  return (
    <DeleteDialog
      noun="payment"
      onDelete={onDelete}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      <p className="font-semibold wrap-anywhere tabular-nums">{describeEntry(payment)}</p>
      <p className="wrap-anywhere">{loanName}</p>
      <p className="wrap-anywhere">{accountName}</p>
      <p>{formatDate(day)}</p>
      <p className="mt-3 wrap-anywhere tabular-nums">
        {describeUndoneChange(accountName, undoneCentavos)}
      </p>
    </DeleteDialog>
  );
}
