import type { RefObject } from "react";
import { FormDialog } from "../components/FormDialog";
import { AccountForm, type AccountToSave } from "./AccountForm";

type AccountFormDialogProps = AccountToSave & {
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
};

/** The form for a new or saved account, over the page. */
export function AccountFormDialog({
  onClose,
  fallbackFocus,
  ...toSave
}: AccountFormDialogProps) {
  return (
    <FormDialog
      title={toSave.account ? "Edit account" : "New account"}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      {(form, onCancel) => <AccountForm ref={form} {...toSave} onCancel={onCancel} />}
    </FormDialog>
  );
}
