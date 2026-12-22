import type { Categories, CommandError, Entry, EntryType } from "../api/types";
import { formatPesos } from "../format/peso";

export const TYPE_LABELS: Record<EntryType, string> = {
  income: "Income",
  expense: "Expense",
};

export function findCategoryLabel(categories: Categories, entry: Entry): string {
  const option = categories[entry.entryType].find(({ key }) => key === entry.category);
  return option?.label ?? entry.category;
}

/** Names an entry in a sentence, such as "Expense of ₱12.50". */
export function describeEntry(entry: Entry): string {
  return `${TYPE_LABELS[entry.entryType]} of ${formatPesos(entry.amountCentavos)}`;
}

export function getErrorMessage(error: CommandError): string {
  return error.kind === "validation"
    ? error.fields.map(({ message }) => message).join(" ")
    : error.message;
}
