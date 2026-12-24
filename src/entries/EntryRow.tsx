import { memo } from "react";
import type { Categories, EditableEntry, Entry, EntryType } from "../api/types";
import { ListRow } from "../components/ListRow";
import { RowActions } from "../components/RowActions";
import { formatDateTime } from "../format/date-time";
import { describeEntry, findCategoryLabel, formatEntryAmount, TYPE_LABELS } from "./describe-entry";
import { TransferAccounts } from "./TransferAccounts";

const TYPE_CLASSES: Record<EntryType, string> = {
  income: "text-income",
  expense: "text-ink",
  transfer: "text-ink",
  adjustment: "text-ink",
};

/**
 * Income points into the pocket, and an expense out of it. A transfer goes from one side to the other. A
 * balance adjustment is a plus and a minus.
 */
const TYPE_ICONS: Record<EntryType, string> = {
  income: "M11 5 5 11M5 6v5h5",
  expense: "M5 11 11 5M6 5h5v5",
  transfer: "M3 5.5h10M10.5 3 13 5.5 10.5 8M13 10.5H3M5.5 8 3 10.5 5.5 13",
  adjustment: "M8 2.5v7M4.5 6h7M4.5 13h7",
};

interface EntryRowProps {
  entry: Entry;
  categories: Categories;
  /** For a transfer, the account the money comes from. */
  accountName: string;
  /** Only for a transfer. */
  toAccountName?: string;
  /** Shows at most 2 lines of the note. Screen readers still get all of it. */
  isNoteShortened?: boolean;
  /** Without an action, its button is not shown. A balance adjustment never has the one to edit it. */
  onEdit?: (entry: EditableEntry) => void;
  onDelete?: (entry: Entry) => void;
}

/**
 * Only drawn again when its entry or the name of an account changes, because there can be hundreds of
 * them.
 */
export const EntryRow = memo(function EntryRow({
  entry,
  categories,
  accountName,
  toAccountName = "",
  isNoteShortened = false,
  onEdit,
  onDelete,
}: EntryRowProps) {
  const isTransfer = entry.entryType === "transfer";
  const isAdjustment = entry.entryType === "adjustment";
  const category = isTransfer || isAdjustment ? null : findCategoryLabel(categories, entry);
  const occurredAt = formatDateTime(entry.occurredAt);
  const place = isTransfer
    ? `from ${accountName} to ${toAccountName}`
    : category === null
      ? accountName
      : `${category}, ${accountName}`;
  const details = `${describeEntry(entry)}, ${place}, ${occurredAt}`;

  return (
    <ListRow icon={TYPE_ICONS[entry.entryType]} iconColor={TYPE_CLASSES[entry.entryType]}>
      {/* In a narrow panel, the amount is always below the category, not only when it does not fit */}
      <div className="flex flex-col @2xs:flex-row @2xs:flex-wrap @2xs:items-baseline @2xs:justify-between @2xs:gap-x-4">
        <p className="font-medium wrap-anywhere">
          {isTransfer ? (
            <TransferAccounts from={accountName} to={toAccountName} />
          ) : (
            (category ?? accountName)
          )}
        </p>
        <p className={`font-medium wrap-anywhere tabular-nums ${TYPE_CLASSES[entry.entryType]}`}>
          <span className="text-sm font-normal text-faded">{TYPE_LABELS[entry.entryType]}</span>{" "}
          {formatEntryAmount(entry)}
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
        <p className="text-sm text-faded wrap-anywhere">
          {category !== null && `${accountName} · `}
          <time dateTime={entry.occurredAt}>{occurredAt}</time>
        </p>
        <RowActions
          details={details}
          onEdit={isAdjustment || !onEdit ? undefined : () => onEdit(entry)}
          onDelete={onDelete && (() => onDelete(entry))}
        />
      </div>
    </ListRow>
  );
});
