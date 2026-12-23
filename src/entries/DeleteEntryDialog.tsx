import type { RefObject } from "react";
import { findAccountName } from "../accounts/describe-account";
import type { Account, Categories, CommandError, Entry } from "../api/types";
import { DeleteDialog } from "../components/DeleteDialog";
import { formatDateTime } from "../format/date-time";
import { describeEntry, findCategoryLabel } from "./describe-entry";
import { TransferAccounts } from "./TransferAccounts";

interface DeleteEntryDialogProps {
  entry: Entry;
  categories: Categories;
  accounts: Account[];
  /** Deletes the entry, and returns the error if that fails. */
  onDelete: () => Promise<CommandError | null>;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

/** Asks before an entry or transfer is deleted. */
export function DeleteEntryDialog({
  entry,
  categories,
  accounts,
  onDelete,
  onClose,
  fallbackFocus,
}: DeleteEntryDialogProps) {
  const isTransfer = entry.entryType === "transfer";
  const accountName = findAccountName(accounts, entry.accountId);

  return (
    <DeleteDialog
      noun={isTransfer ? "transfer" : "entry"}
      onDelete={onDelete}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      <p className="font-semibold wrap-anywhere">{describeEntry(entry)}</p>
      {!isTransfer && <p>{findCategoryLabel(categories, entry)}</p>}
      <p className="wrap-anywhere">
        {isTransfer ? (
          <TransferAccounts
            from={accountName}
            to={findAccountName(accounts, entry.toAccountId)}
          />
        ) : (
          accountName
        )}
      </p>
      <p>{formatDateTime(entry.occurredAt)}</p>
    </DeleteDialog>
  );
}
