import type { ReactNode } from "react";
import { findAccountName } from "../accounts/describe-account";
import type {
  Account,
  Categories,
  DeletableEntry,
  EditableEntry,
  Entry,
  Loan,
} from "../api/types";
import { Button } from "../components/Button";
import { EntryRow } from "./EntryRow";

interface EntryListProps {
  entries: Entry[];
  categories: Categories;
  accounts: Account[];
  loans: Loan[];
  /** Shown instead of the list when there are no entries. */
  emptyMessage: string;
  /** A button below that message. */
  emptyAction?: ReactNode;
  areNotesShortened?: boolean;
  /** Whether to offer more entries than those given. */
  hasMore?: boolean;
  onShowMore?: () => void;
  onEdit?: (entry: EditableEntry) => void;
  onDelete?: (entry: DeletableEntry) => void;
}

export function EntryList({
  entries,
  categories,
  accounts,
  loans,
  emptyMessage,
  emptyAction,
  areNotesShortened = false,
  hasMore = false,
  onShowMore,
  onEdit,
  onDelete,
}: EntryListProps) {
  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 py-4">
        <p className="text-faded">{emptyMessage}</p>
        {emptyAction}
      </div>
    );
  }

  return (
    <>
      {/* The space at the end is for the tooltips of the last row */}
      <ul className={`divide-y divide-seam ${onDelete && !hasMore ? "pb-4" : ""}`}>
        {entries.map((entry) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            categories={categories}
            accountName={findAccountName(accounts, entry.accountId)}
            toAccountName={
              entry.entryType === "transfer" ? findAccountName(accounts, entry.toAccountId) : ""
            }
            loanName={loans.find(({ id }) => id === entry.loanId)?.name}
            isNoteShortened={areNotesShortened}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </ul>
      {hasMore && (
        <div className="border-t border-seam py-4">
          <Button onClick={onShowMore}>Show more</Button>
        </div>
      )}
    </>
  );
}
