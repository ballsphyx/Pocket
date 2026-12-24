import type { Categories, Entry, EntryType, IncomeOrExpense } from "../api/types";
import { formatDifference, formatPesos } from "../format/peso";

export const TYPE_LABELS: Record<EntryType, string> = {
  income: "Income",
  expense: "Expense",
  transfer: "Transfer",
  adjustment: "Balance adjustment",
};

/** What a question about deleting one calls it. */
export const TYPE_NOUNS: Record<EntryType, string> = {
  income: "entry",
  expense: "entry",
  transfer: "transfer",
  adjustment: "balance adjustment",
};

export function findCategoryLabel(categories: Categories, entry: IncomeOrExpense): string {
  const option = categories[entry.entryType].find(({ key }) => key === entry.category);
  return option?.label ?? entry.category;
}

/** Shows the amount of an entry. Only that of a balance adjustment has a sign, because it can go both ways. */
export function formatEntryAmount({ entryType, amountCentavos }: Entry): string {
  return entryType === "adjustment" ? formatDifference(amountCentavos) : formatPesos(amountCentavos);
}

/** Names an entry in a sentence, such as "Expense of ₱12.50". */
export function describeEntry(entry: Entry): string {
  return `${TYPE_LABELS[entry.entryType]} of ${formatEntryAmount(entry)}`;
}
