import type { RefObject } from "react";
import { findAccountName } from "../accounts/describe-account";
import type { Account, CommandError, Loan } from "../api/types";
import { DeleteDialog } from "../components/DeleteDialog";
import { describeUndoneChange, KIND_TEXTS } from "./describe-loan";

interface DeleteLoanDialogProps {
  loan: Loan;
  accounts: Account[];
  /** Deletes the loan, and returns the error if that fails. */
  onDelete: () => Promise<CommandError | null>;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

/** Asks before a loan is deleted with its payments, and says what that does to balances. */
export function DeleteLoanDialog({
  loan,
  accounts,
  onDelete,
  onClose,
  fallbackFocus,
}: DeleteLoanDialogProps) {
  return (
    <DeleteDialog noun="loan" onDelete={onDelete} onClose={onClose} fallbackFocus={fallbackFocus}>
      <p className="font-semibold wrap-anywhere">{loan.name}</p>
      <p>{KIND_TEXTS[loan.kind]}</p>
      <div className="mt-3 wrap-anywhere tabular-nums">
        {loan.undoneChanges.map(({ accountId, centavos }) => (
          <p key={accountId}>
            {describeUndoneChange(findAccountName(accounts, accountId), centavos)}
          </p>
        ))}
        {loan.undoneChanges.length === 0 && <p>No balance will change.</p>}
      </div>
    </DeleteDialog>
  );
}
