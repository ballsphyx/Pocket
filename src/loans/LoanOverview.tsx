import type { Loan } from "../api/types";
import { Button } from "../components/Button";
import { Panel } from "../components/Panel";
import { formatPesos } from "../format/peso";
import { describeDueDate, STATUS_TEXTS } from "./describe-loan";

/** More would push the entries added last too far down in a narrow window. */
const LOAN_COUNT = 4;

interface LoanOverviewProps {
  /** In the order given by Rust, where those that are due first come first. */
  loans: Loan[];
  /** Opens the page with all loans, where they can be changed. */
  onGoToLoans: () => void;
}

/** The next payment of the loans that are due first, or where to add a loan. Nothing can be changed here. */
export function LoanOverview({ loans, onGoToLoans }: LoanOverviewProps) {
  if (loans.length === 0) {
    return (
      <Panel heading="Loans">
        <div className="flex flex-col items-start gap-4 py-4">
          <p className="text-faded">You have no loans yet. Add one on the Loans page.</p>
          <Button onClick={onGoToLoans}>Go to Loans</Button>
        </div>
      </Panel>
    );
  }
  const due = loans.filter(({ nextDueDate }) => nextDueDate !== null).slice(0, LOAN_COUNT);

  return (
    <Panel
      heading="Loans"
      action={
        <Button accessibleName="See all loans" onClick={onGoToLoans}>
          See all
        </Button>
      }
    >
      {due.length === 0 ? (
        <p className="py-4 text-faded">You have no payments due.</p>
      ) : (
        <ul className="divide-y divide-seam">
          {due.map((loan) => (
            <NextPayment key={loan.id} loan={loan} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function NextPayment({ loan }: { loan: Loan }) {
  const status = STATUS_TEXTS[loan.status];
  return (
    <li className="py-3 wrap-anywhere tabular-nums">
      <div className="flex flex-wrap justify-between gap-x-4">
        <h3 className="min-w-0 font-medium">{loan.name}</h3>
        {loan.nextPaymentCentavos !== null && (
          <p className="font-medium">{formatPesos(loan.nextPaymentCentavos)}</p>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 text-sm">
        <p className="text-faded">{describeDueDate(loan)}</p>
        {status && <p>{status}</p>}
      </div>
    </li>
  );
}
