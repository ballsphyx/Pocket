import type { RefObject } from "react";
import type { Account, Categories, CommandError, EditableEntry, EntryInput } from "../api/types";
import { FormDialog } from "../components/FormDialog";
import { EntryForm } from "./EntryForm";

interface EntryFormDialogProps {
  /** The entry to edit. Without one, the dialog is for a new entry. */
  entry?: EditableEntry;
  categories: Categories;
  accounts: Account[];
  /** Saves the values, and returns the error if that fails. */
  onSave: (input: EntryInput) => Promise<CommandError | null>;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

/** The form for a new or saved entry, over the page. */
export function EntryFormDialog({
  entry,
  categories,
  accounts,
  onSave,
  onClose,
  fallbackFocus,
}: EntryFormDialogProps) {
  return (
    <FormDialog
      title={entry ? `Edit ${entry.entryType === "transfer" ? "transfer" : "entry"}` : "New entry"}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      {(form, onCancel) => (
        <EntryForm
          ref={form}
          entry={entry}
          categories={categories}
          accounts={accounts}
          onSave={onSave}
          onCancel={onCancel}
        />
      )}
    </FormDialog>
  );
}
