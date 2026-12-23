import { findAccountName } from "../accounts/describe-account";
import type { Account, Entry, EntryType } from "../api/types";
import { formatPesos } from "../format/peso";
import { TYPE_LABELS } from "./describe-entry";
import { TransferAccounts } from "./TransferAccounts";

const TYPE_CLASSES: Record<EntryType, string> = {
  income: "text-income",
  expense: "text-danger",
  transfer: "",
};

interface NotifiedAmountProps {
  entry: Entry;
  accounts: Account[];
}

/** The type and amount of the entry that a notification is about, and both accounts of a transfer. */
export function NotifiedAmount({ entry, accounts }: NotifiedAmountProps) {
  return (
    <>
      <span>
        <span className="text-sm font-normal text-faded">{TYPE_LABELS[entry.entryType]}</span>{" "}
        <span className={`font-semibold tabular-nums ${TYPE_CLASSES[entry.entryType]}`}>
          {formatPesos(entry.amountCentavos)}
        </span>
      </span>{" "}
      {entry.entryType === "transfer" && (
        <TransferAccounts
          from={findAccountName(accounts, entry.accountId)}
          to={findAccountName(accounts, entry.toAccountId)}
        />
      )}
    </>
  );
}
