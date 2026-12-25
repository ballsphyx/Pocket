import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { LoanDueDate } from "../api/types";
import { Button } from "../components/Button";
import { formatDate } from "../format/date-time";
import { formatPesos } from "../format/peso";

const PAGE_SIZE = 100;

const STATUS_LABELS: Record<LoanDueDate["status"], string> = {
  paid: "Paid",
  overdue: "Overdue",
  unpaid: "Unpaid",
};

interface DueDateListProps {
  /** At least one, in order. */
  dueDates: LoanDueDate[];
}

/** When each payment of a loan is due. It starts with the ones around the earliest that is not paid. */
export function DueDateList({ dueDates }: DueDateListProps) {
  const [{ start, end }, setShown] = useState(() => {
    const firstUnpaid = Math.max(dueDates.findIndex(({ status }) => status !== "paid"), 0);
    const first = firstUnpaid - (firstUnpaid % PAGE_SIZE);
    return { start: first, end: first + PAGE_SIZE };
  });
  const table = useRef<HTMLTableElement>(null);

  /** Focus moves to the table when there is no more to show, because the pressed button is then gone. */
  function show(shown: { start: number; end: number }) {
    flushSync(() => setShown(shown));
    if (document.activeElement === document.body) {
      table.current?.focus({ preventScroll: true });
    }
  }

  return (
    <>
      {start > 0 && (
        <div className="pb-2">
          <Button
            accessibleName="Show earlier payments"
            onClick={() => show({ start: start - PAGE_SIZE, end })}
          >
            Show earlier
          </Button>
        </div>
      )}
      <table ref={table} aria-label="Payments" tabIndex={-1} className="w-full tabular-nums">
        <thead className="sr-only">
          <tr>
            <th scope="col">Number</th>
            <th scope="col">Due date</th>
            <th scope="col">Amount</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-seam">
          {dueDates.slice(start, end).map(({ number, date, amountCentavos, status }) => (
            <tr key={number} className="align-baseline">
              <th scope="row" className="py-2 pr-3 text-right text-sm font-normal text-faded">
                {number}
              </th>
              <td className="py-2 pr-3">{formatDate(date)}</td>
              <td className="py-2 pr-3 text-right font-medium wrap-anywhere">
                {formatPesos(amountCentavos)}
              </td>
              <td className={`w-0 py-2 text-sm ${status === "paid" ? "text-faded" : ""}`}>
                {STATUS_LABELS[status]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {end < dueDates.length && (
        <div className="border-t border-seam pt-4">
          <Button
            accessibleName="Show more payments"
            onClick={() => show({ start, end: end + PAGE_SIZE })}
          >
            Show more
          </Button>
        </div>
      )}
    </>
  );
}
