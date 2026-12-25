import { type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { findAccountName } from "../accounts/describe-account";
import type { Account, Loan, LoanEntry } from "../api/types";
import { Button } from "../components/Button";
import { ListRow } from "../components/ListRow";
import { RowActions } from "../components/RowActions";
import { describeEntry, formatEntryAmount, TYPE_ICONS, TYPE_LABELS } from "../entries/describe-entry";
import { formatDate } from "../format/date-time";
import { formatPesos } from "../format/peso";

const PAGE_SIZE = 100;

interface LoanHistoryProps {
  loan: Loan;
  /** Everything that changed a balance, latest first. */
  history: LoanEntry[];
  accounts: Account[];
  /** Asks before a payment is deleted. */
  onDelete: (payment: LoanEntry) => void;
}

/**
 * All the money that moved for a loan, with borrowing or lending it at the end, also when that changed nothing.
 * Only payments can be deleted here. The rest changes and goes with the loan.
 */
export function LoanHistory({ loan, history, accounts, onDelete }: LoanHistoryProps) {
  const [shownCount, setShownCount] = useState(PAGE_SIZE);
  const list = useRef<HTMLUListElement>(null);
  const hasUnchangedOrigin = loan.date !== null && !loan.changedBalance;
  const count = history.length + (hasUnchangedOrigin ? 1 : 0);

  if (count === 0) {
    return <p className="text-faded">Nothing has been recorded yet.</p>;
  }

  /** Focus moves to the list when there is no more to show, because the pressed button is then gone. */
  function showMore() {
    flushSync(() => setShownCount(shownCount + PAGE_SIZE));
    if (document.activeElement === document.body) {
      list.current?.focus({ preventScroll: true });
    }
  }

  return (
    <>
      <ul ref={list} aria-label="History" tabIndex={-1} className="divide-y divide-seam">
        {history.slice(0, shownCount).map((entry) => {
          const accountName = findAccountName(accounts, entry.accountId);
          const [date = ""] = entry.occurredAt.split("T");
          const isPayment = entry.entryType === "payment" || entry.entryType === "repayment";
          return (
            <HistoryRow
              key={entry.id}
              entryType={entry.entryType}
              amount={formatEntryAmount(entry)}
              accountName={accountName}
              date={date}
              action={
                isPayment && (
                  <RowActions
                    details={`${describeEntry(entry)}, ${accountName}, ${formatDate(date)}`}
                    onDelete={() => onDelete(entry)}
                  />
                )
              }
            />
          );
        })}
        {hasUnchangedOrigin && count <= shownCount && (
          <HistoryRow
            entryType={loan.kind === "lent" ? "lending" : "borrowing"}
            amount={formatPesos(loan.amountCentavos)}
            accountName={findAccountName(accounts, loan.accountId ?? 0)}
            date={loan.date ?? ""}
            isBalanceUnchanged
          />
        )}
      </ul>
      {count > shownCount && (
        <div className="border-t border-seam pt-4">
          <Button accessibleName="Show more history" onClick={showMore}>
            Show more
          </Button>
        </div>
      )}
    </>
  );
}

interface HistoryRowProps {
  entryType: LoanEntry["entryType"];
  amount: string;
  accountName: string;
  /** As `YYYY-MM-DD`, because users only chose the day. */
  date: string;
  isBalanceUnchanged?: boolean;
  /** What can be done with it. */
  action?: ReactNode;
}

function HistoryRow({
  entryType,
  amount,
  accountName,
  date,
  isBalanceUnchanged = false,
  action,
}: HistoryRowProps) {
  return (
    <ListRow icon={TYPE_ICONS[entryType]}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="font-medium">{TYPE_LABELS[entryType]}</p>
        <p className="font-medium wrap-anywhere tabular-nums">{amount}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="text-sm text-faded wrap-anywhere">
          {`${accountName} · `}
          <time dateTime={date}>{formatDate(date)}</time>
        </p>
        {action}
      </div>
      {isBalanceUnchanged && <p className="text-sm text-faded">Did not change the balance</p>}
    </ListRow>
  );
}
