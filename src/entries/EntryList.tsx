import type { Categories, Entry } from "../api/types";
import { Button } from "../components/Button";
import { EntryRow } from "./EntryRow";

interface EntryListProps {
  entries: Entry[];
  hasMore: boolean;
  categories: Categories;
  onShowMore: () => void;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
}

export function EntryList({
  entries,
  hasMore,
  categories,
  onShowMore,
  onEdit,
  onDelete,
}: EntryListProps) {
  if (entries.length === 0) {
    return (
      <p className="py-4 text-faded">
        Nothing here yet. Log your first entry with the form, and it will show up here.
      </p>
    );
  }

  return (
    <>
      <ul className="divide-y divide-seam">
        {entries.map((entry) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            categories={categories}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </ul>
      {hasMore && (
        <div className="border-t border-seam pt-4">
          <Button onClick={onShowMore}>Show more</Button>
        </div>
      )}
    </>
  );
}
