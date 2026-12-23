import { memo } from "react";
import type { Categories, Entry, EntryType } from "../api/types";
import { Button } from "../components/Button";
import { formatDateTime } from "../format/date-time";
import { formatPesos } from "../format/peso";
import { describeEntry, findCategoryLabel, TYPE_LABELS } from "./describe-entry";

const TYPE_CLASSES: Record<EntryType, string> = {
  income: "text-income",
  expense: "text-ink",
};

/** Income points into the pocket, and an expense out of it. */
const TYPE_ARROWS: Record<EntryType, string> = {
  income: "M11 5 5 11M5 6v5h5",
  expense: "M5 11 11 5M6 5h5v5",
};

interface EntryRowProps {
  entry: Entry;
  categories: Categories;
  /** Shows at most 2 lines of the note. Screen readers still get all of it. */
  isNoteShortened?: boolean;
  /** Without an action, its button is not shown. */
  onEdit?: (entry: Entry) => void;
  onDelete?: (entry: Entry) => void;
}

/** Only drawn again when its entry changes, because there can be hundreds of them. */
export const EntryRow = memo(function EntryRow({
  entry,
  categories,
  isNoteShortened = false,
  onEdit,
  onDelete,
}: EntryRowProps) {
  const category = findCategoryLabel(categories, entry);
  const occurredAt = formatDateTime(entry.occurredAt);
  // Every row has the same two buttons, so their names say which entry they are for
  const details = `${describeEntry(entry)}, ${category}, ${occurredAt}`;

  return (
    <li className="flex gap-3 py-4">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-control glass"
      >
        <svg viewBox="0 0 16 16" className={`size-4 fill-none ${TYPE_CLASSES[entry.entryType]}`}>
          <path
            d={TYPE_ARROWS[entry.entryType]}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <p className="font-medium">{category}</p>
          <p className={`font-medium tabular-nums ${TYPE_CLASSES[entry.entryType]}`}>
            <span className="text-sm font-normal text-faded">{TYPE_LABELS[entry.entryType]}</span>{" "}
            {formatPesos(entry.amountCentavos)}
          </p>
        </div>
        {entry.note !== null && (
          <p
            className={`wrap-anywhere whitespace-pre-line ${isNoteShortened ? "line-clamp-2" : ""}`}
          >
            {entry.note}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <p className="text-sm text-faded">
            <time dateTime={entry.occurredAt}>{occurredAt}</time>
          </p>
          <div className="-mx-3 flex">
            {onEdit && (
              <Button
                variant="quiet"
                accessibleName={`Edit ${details}`}
                onClick={() => onEdit(entry)}
              >
                Edit
              </Button>
            )}
            {onDelete && (
              <Button
                variant="quiet"
                accessibleName={`Delete ${details}`}
                onClick={() => onDelete(entry)}
              >
                Delete
              </Button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
});
