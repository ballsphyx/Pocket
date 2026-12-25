import { findAccountName } from "../accounts/describe-account";
import type { Account, DeletableEntry } from "../api/types";
import { formatEntryAmount, TYPE_LABELS } from "./describe-entry";
import { TransferAccounts } from "./TransferAccounts";

const TYPE_CLASSES: Record<DeletableEntry["entryType"], string> = {
  income: "text-income",
  expense: "text-danger",
  transfer: "",
  adjustment: "",
};

interface NotifiedAmountProps {
  entry: DeletableEntry;
  accounts: Account[];
}

/**
 * The type and amount of the entry that a notification is about, with both accounts of a transfer and the one
 * of a balance adjustment.
 */
export function NotifiedAmount({ entry, accounts }: NotifiedAmountProps) {
  return (
    <>
      <span>
        <span className="text-sm font-normal text-faded">{TYPE_LABELS[entry.entryType]}</span>{" "}
        <span className={`font-semibold tabular-nums ${TYPE_CLASSES[entry.entryType]}`}>
          {formatEntryAmount(entry)}
        </span>
      </span>{" "}
      {entry.entryType === "transfer" && (
        <TransferAccounts
          from={findAccountName(accounts, entry.accountId)}
          to={findAccountName(accounts, entry.toAccountId)}
        />
      )}
      {entry.entryType === "adjustment" && (
        <span>{findAccountName(accounts, entry.accountId)}</span>
      )}
    </>
  );
}
