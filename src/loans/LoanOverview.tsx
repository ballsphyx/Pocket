import type { Loan } from "../api/types";
import { Button } from "../components/Button";
import { Panel } from "../components/Panel";
import { formatPesos } from "../format/peso";
import { describeDueDate, describeLeft, KIND_TEXTS, STATUS_TEXTS } from "./describe-loan";

interface LoanOverviewProps {
  /** In the order given by Rust: those that are due first, then those without a due date, then paid ones. */
  loans: Loan[];
  /** Opens the page with all loans, where they can be changed. */
  onGoToLoans: () => void;
}

/** Every loan that is not paid, whatever its kind, or where to add a loan. Nothing can be changed here. */
export function LoanOverview({ loans, onGoToLoans }: LoanOverviewProps) {
  if (loans.length === 0) {
    return (
      <Panel heading="Loans" hasScrollStop>
        <div className="flex flex-col items-start gap-4 py-4">
          <p className="text-faded">You have no loans yet. Add one on the Loans page.</p>
          <Button onClick={onGoToLoans}>Go to Loans</Button>
        </div>
      </Panel>
    );
  }
  const unpaid = loans.filter(({ status }) => status !== "paid");

  return (
    <Panel
      heading="Loans"
      hasScrollStop
      action={
        <Button accessibleName="See all loans" onClick={onGoToLoans}>
          See all
        </Button>
      }
    >
      {unpaid.length === 0 ? (
        <p className="py-4 text-faded">All your loans are paid.</p>
      ) : (
        <ul className="divide-y divide-seam">
          {unpaid.map((loan) => (
            <UnpaidLoan key={loan.id} loan={loan} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** What is due next, or what is left when nothing is scheduled. */
function UnpaidLoan({ loan }: { loan: Loan }) {
  const status = STATUS_TEXTS[loan.status];
  return (
    <li className="py-3 wrap-anywhere tabular-nums">
      <div className="flex flex-wrap justify-between gap-x-4">
        <h3 className="min-w-0 font-medium">{loan.name}</h3>
        <p className="font-medium">
          {loan.nextPaymentCentavos === null
            ? describeLeft(loan)
            : formatPesos(loan.nextPaymentCentavos)}
        </p>
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 text-sm">
        <p className="text-faded">{`${describeDueDate(loan)} · ${KIND_TEXTS[loan.kind]}`}</p>
        {status && <p>{status}</p>}
      </div>
    </li>
  );
}
