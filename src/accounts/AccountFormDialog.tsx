import type { RefObject } from "react";
import type { Account, AccountInput, CommandError } from "../api/types";
import { FormDialog } from "../components/FormDialog";
import { AccountForm } from "./AccountForm";

interface AccountFormDialogProps {
  /** The account to edit. Without one, the form is for a new account. */
  account?: Account;
  /** Saves the values, and returns the error if that fails. */
  onSave: (input: AccountInput) => Promise<CommandError | null>;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

/** The form for a new or saved account, over the page. */
export function AccountFormDialog({
  account,
  onSave,
  onClose,
  fallbackFocus,
}: AccountFormDialogProps) {
  return (
    <FormDialog
      title={account ? "Edit account" : "New account"}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      {(form, onCancel) => (
        <AccountForm ref={form} account={account} onSave={onSave} onCancel={onCancel} />
      )}
    </FormDialog>
  );
}
