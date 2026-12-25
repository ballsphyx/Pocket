import type { Ref } from "react";
import type { Loan } from "../api/types";
import { Button } from "../components/Button";
import { ListRow } from "../components/ListRow";
import { RowActions } from "../components/RowActions";
import { formatPesos } from "../format/peso";
import {
  describeDueDate,
  describeLeft,
  describePaid,
  describePaymentAction,
  KIND_TEXTS,
  LOAN_ICON,
  STATUS_TEXTS,
} from "./describe-loan";

interface LoanRowProps {
  loan: Loan;
  /** The button that opens its details. */
  ref?: Ref<HTMLButtonElement>;
  onOpen: (loan: Loan) => void;
  /** Asks for the next payment. */
  onPay: (loan: Loan) => void;
  onEdit: (loan: Loan) => void;
  onDelete: (loan: Loan) => void;
}

/** One loan with what is due and paid. Pressing it anywhere but on its other buttons opens its details. */
export function LoanRow({ loan, ref, onOpen, onPay, onEdit, onDelete }: LoanRowProps) {
  const status = STATUS_TEXTS[loan.status];
  const dueDate = describeDueDate(loan);
  const paymentAction = describePaymentAction(loan);

  return (
    <ListRow icon={LOAN_ICON} isPressable>
      <div className="flex justify-between gap-4">
        <h3 className="min-w-0">
          <Button
            ref={ref}
            variant="row"
            accessibleName={`${loan.name}, open loan`}
            onClick={() => onOpen(loan)}
          >
            {loan.name}
          </Button>
        </h3>
        {status && <p className="shrink-0 text-sm">{status}</p>}
      </div>
      <p className="text-sm text-faded">{KIND_TEXTS[loan.kind]}</p>
      {dueDate && <p>{dueDate}</p>}
      <div className="flex flex-wrap justify-between gap-x-4 wrap-anywhere tabular-nums">
        <p className="text-faded">{describePaid(loan)}</p>
        <p className="font-medium">{`${formatPesos(loan.totalCentavos)} total`}</p>
      </div>
      <div className="-ml-3 flex flex-wrap items-center justify-between gap-x-4">
        {loan.status !== "paid" && (
          <div className="relative z-10">
            <Button
              variant="quiet"
              accessibleName={`${paymentAction}, ${loan.name}, ${describeLeft(loan)}`}
              onClick={() => onPay(loan)}
            >
              {paymentAction}
            </Button>
          </div>
        )}
        <div className="relative z-10 ml-auto">
          <RowActions
            details={`${loan.name}, ${describeLeft(loan)}`}
            onEdit={() => onEdit(loan)}
            onDelete={() => onDelete(loan)}
          />
        </div>
      </div>
    </ListRow>
  );
}
