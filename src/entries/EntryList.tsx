import { findAccountName } from "../accounts/describe-account";
import type { Account, Categories, EditableEntry, Entry } from "../api/types";
import { Button } from "../components/Button";
import { EntryRow } from "./EntryRow";

interface EntryListProps {
  entries: Entry[];
  categories: Categories;
  accounts: Account[];
  /** Shown instead of the list when there are no entries. */
  emptyMessage: string;
  areNotesShortened?: boolean;
  /** Whether to offer more entries than those given. */
  hasMore?: boolean;
  onShowMore?: () => void;
  onEdit?: (entry: EditableEntry) => void;
  onDelete?: (entry: Entry) => void;
}

export function EntryList({
  entries,
  categories,
  accounts,
  emptyMessage,
  areNotesShortened = false,
  hasMore = false,
  onShowMore,
  onEdit,
  onDelete,
}: EntryListProps) {
  if (entries.length === 0) {
    return <p className="py-4 text-faded">{emptyMessage}</p>;
  }

  return (
    <>
      <ul className="divide-y divide-seam">
        {entries.map((entry) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            categories={categories}
            accountName={findAccountName(accounts, entry.accountId)}
            toAccountName={
              entry.entryType === "transfer" ? findAccountName(accounts, entry.toAccountId) : ""
            }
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
