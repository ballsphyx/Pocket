import type {
  Categories,
  DeletableEntry,
  Entry,
  EntryType,
  IncomeOrExpense,
} from "../api/types";
import { formatDifference, formatPesos } from "../format/peso";

export const TYPE_LABELS: Record<EntryType, string> = {
  income: "Income",
  expense: "Expense",
  transfer: "Transfer",
  adjustment: "Balance adjustment",
  borrowing: "Borrowed",
  lending: "Lent",
  payment: "Loan payment",
  repayment: "Paid back",
};

const INTO_POCKET = "M11 5 5 11M5 6v5h5";
const OUT_OF_POCKET = "M5 11 11 5M6 5h5v5";

/**
 * Income points into the pocket, and an expense out of it, and so does money of a loan. A transfer goes from
 * one side to the other. A balance adjustment is a plus and a minus.
 */
export const TYPE_ICONS: Record<EntryType, string> = {
  income: INTO_POCKET,
  expense: OUT_OF_POCKET,
  transfer: "M3 5.5h10M10.5 3 13 5.5 10.5 8M13 10.5H3M5.5 8 3 10.5 5.5 13",
  adjustment: "M8 2.5v7M4.5 6h7M4.5 13h7",
  borrowing: INTO_POCKET,
  lending: OUT_OF_POCKET,
  payment: OUT_OF_POCKET,
  repayment: INTO_POCKET,
};

/** What a question about deleting one calls it. */
export const TYPE_NOUNS: Record<DeletableEntry["entryType"], string> = {
  income: "entry",
  expense: "entry",
  transfer: "transfer",
  adjustment: "balance adjustment",
};

export function findCategoryLabel(categories: Categories, entry: IncomeOrExpense): string {
  const option = categories[entry.entryType].find(({ key }) => key === entry.category);
  return option?.label ?? entry.category;
}

/** Shows the amount of an entry. That of a balance adjustment or a loan has a sign, because it can go both ways. */
export function formatEntryAmount({ entryType, amountCentavos }: Entry): string {
  switch (entryType) {
    case "adjustment":
    case "borrowing":
    case "repayment":
      return formatDifference(amountCentavos);
    case "lending":
    case "payment":
      return formatDifference(-amountCentavos);
    default:
      return formatPesos(amountCentavos);
  }
}

/** Names an entry in a sentence, such as "Expense of ₱12.50". */
export function describeEntry(entry: Entry): string {
  return `${TYPE_LABELS[entry.entryType]} of ${formatEntryAmount(entry)}`;
}
