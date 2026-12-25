import { memo } from "react";
import type { Categories, DeletableEntry, EditableEntry, Entry, EntryType } from "../api/types";
import { ListRow } from "../components/ListRow";
import { RowActions } from "../components/RowActions";
import { formatDate, formatDateTime } from "../format/date-time";
import {
  describeEntry,
  findCategoryLabel,
  formatEntryAmount,
  TYPE_ICONS,
  TYPE_LABELS,
} from "./describe-entry";
import { TransferAccounts } from "./TransferAccounts";

const TYPE_CLASSES: Record<EntryType, string> = {
  income: "text-income",
  expense: "text-ink",
  transfer: "text-ink",
  adjustment: "text-ink",
  borrowing: "text-ink",
  lending: "text-ink",
  payment: "text-ink",
  repayment: "text-ink",
};

interface EntryRowProps {
  entry: Entry;
  categories: Categories;
  /** For a transfer, the account the money comes from. */
  accountName: string;
  /** Only for a transfer. */
  toAccountName?: string;
  /** Only for money of a loan. */
  loanName?: string;
  /** Shows at most 2 lines of the note. Screen readers still get all of it. */
  isNoteShortened?: boolean;
  /**
   * Without an action, its button is not shown. A balance adjustment never has the one to edit it, and money of
   * a loan has none, because it can only be changed with its loan.
   */
  onEdit?: (entry: EditableEntry) => void;
  onDelete?: (entry: DeletableEntry) => void;
}

/**
 * Only drawn again when its entry or the name of an account or loan changes, because there can be hundreds of
 * them.
 */
export const EntryRow = memo(function EntryRow({
  entry,
  categories,
  accountName,
  toAccountName = "",
  loanName = "",
  isNoteShortened = false,
  onEdit,
  onDelete,
}: EntryRowProps) {
  const isTransfer = entry.entryType === "transfer";
  const isAdjustment = entry.entryType === "adjustment";
  const isOfLoan = entry.loanId !== null;
  const category =
    isTransfer || isAdjustment || isOfLoan ? null : findCategoryLabel(categories, entry);
  /** What it was for, above the account. */
  const purpose = isOfLoan ? loanName : category;
  // The user only chose the day on which money of a loan moved
  const [day = ""] = entry.occurredAt.split("T");
  const occurredAt = isOfLoan ? formatDate(day) : formatDateTime(entry.occurredAt);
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
            (purpose ?? accountName)
          )}
        </p>
        <p className={`font-medium wrap-anywhere tabular-nums ${TYPE_CLASSES[entry.entryType]}`}>
          <span className="text-sm font-normal text-faded">{TYPE_LABELS[entry.entryType]}</span>{" "}
          {/* Moves to the next line as a whole, so that its sign stays with it */}
          <span className="inline-block">{formatEntryAmount(entry)}</span>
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
          {purpose !== null && `${accountName} · `}
          <time dateTime={isOfLoan ? day : entry.occurredAt}>{occurredAt}</time>
        </p>
        {!isOfLoan && (
          <RowActions
            details={details}
            onEdit={isAdjustment || !onEdit ? undefined : () => onEdit(entry)}
            onDelete={onDelete && (() => onDelete(entry))}
          />
        )}
      </div>
    </ListRow>
  );
});
