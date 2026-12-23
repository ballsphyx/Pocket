import { type RefObject, useId } from "react";
import type { Account, CommandError } from "../api/types";
import { Button } from "../components/Button";
import { DeleteDialog } from "../components/DeleteDialog";
import { Dialog } from "../components/Dialog";
import { ACCOUNT_TYPES } from "./describe-account";

interface DeleteAccountDialogProps {
  account: Account;
  /** Deletes the account, and returns the error if that fails. */
  onDelete: () => Promise<CommandError | null>;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

/** Asks before an account is deleted, or explains why it cannot be. */
export function DeleteAccountDialog({
  account,
  onDelete,
  onClose,
  fallbackFocus,
}: DeleteAccountDialogProps) {
  const explanationId = useId();

  if (account.inUseMessage !== null) {
    return (
      <Dialog
        title="This account cannot be deleted."
        descriptionId={explanationId}
        onCancel={onClose}
        fallbackFocus={fallbackFocus}
      >
        <div className="flex flex-col gap-3">
          <p id={explanationId} className="mb-1 wrap-anywhere">
            {account.inUseMessage}
          </p>
          <Button onClick={onClose}>Close</Button>
        </div>
      </Dialog>
    );
  }

  return (
    <DeleteDialog
      noun="account"
      onDelete={onDelete}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      <p className="font-semibold wrap-anywhere">{account.name}</p>
      <p>{ACCOUNT_TYPES[account.accountType].label}</p>
    </DeleteDialog>
  );
}
