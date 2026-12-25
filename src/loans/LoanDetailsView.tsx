import { type ReactNode, type Ref, type RefObject, useId } from "react";
import { findAccountName } from "../accounts/describe-account";
import type { Account, Loan, LoanDetails, LoanEntry } from "../api/types";
import { Button } from "../components/Button";
import { Panel } from "../components/Panel";
import { RowActions } from "../components/RowActions";
import { UsageBar } from "../components/UsageBar";
import { DueDateList } from "./DueDateList";
import {
  describeEntered,
  describeLeft,
  describeNextPayment,
  describePaidAmount,
  describePaidBefore,
  describePaidCount,
  describePaymentAction,
  KIND_TEXTS,
  STATUS_TEXTS,
} from "./describe-loan";
import { LoanHistory } from "./LoanHistory";

interface LoanDetailsViewProps {
  details: LoanDetails;
  accounts: Account[];
  section: RefObject<HTMLElement | null>;
  /** Shows the list again. */
  onBack: () => void;
  onPay: (loan: Loan) => void;
  onEdit: (loan: Loan) => void;
  onDelete: (loan: Loan) => void;
  onDeletePayment: (payment: LoanEntry) => void;
  /** Around the history. Lets code move focus to it. */
  historySection: RefObject<HTMLDivElement | null>;
}

/** One loan in full. Only what is below the buttons at its top scrolls, so that these stay in reach. */
export function LoanDetailsView({
  details: { loan, dueDates, history },
  accounts,
  section,
  onBack,
  onPay,
  onEdit,
  onDelete,
  onDeletePayment,
  historySection,
}: LoanDetailsViewProps) {
  const status = STATUS_TEXTS[loan.status];
  const paidCount = describePaidCount(loan);
  const nextPayment = describeNextPayment(loan);
  const paidBefore = describePaidBefore(loan);
  const paymentAction = describePaymentAction(loan);
  const accountName = findAccountName(accounts, loan.accountId ?? 0);

  return (
    <Panel
      ref={section}
      heading={loan.name}
      top={
        <>
          <Button onClick={onBack}>Back to loans</Button>
          <RowActions
            details={`${loan.name}, ${describeLeft(loan)}`}
            onEdit={() => onEdit(loan)}
            onDelete={() => onDelete(loan)}
          />
        </>
      }
    >
      <div className="flex flex-col gap-6 py-4">
        <div className="flex flex-col gap-1 wrap-anywhere tabular-nums">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="min-w-0 text-lg leading-tight font-semibold wrap-anywhere">
              {loan.name}
            </h2>
            {status && <p className="shrink-0 text-sm">{status}</p>}
          </div>
          <p className="text-sm text-faded">{KIND_TEXTS[loan.kind]}</p>
          <p className="mt-2 text-amount font-semibold">{describeLeft(loan)}</p>
          <div className="my-2">
            <UsageBar usedCentavos={loan.paidCentavos} ofCentavos={loan.totalCentavos} />
          </div>
          <p>{[describePaidAmount(loan), paidCount].filter(Boolean).join(" · ")}</p>
          {nextPayment && <p>{nextPayment}</p>}
          {paidBefore && <p className="text-sm text-faded">{paidBefore}</p>}
          {loan.status !== "paid" && (
            <div className="mt-3">
              <Button
                variant="primary"
                accessibleName={`${paymentAction}, ${loan.name}, ${describeLeft(loan)}`}
                onClick={() => onPay(loan)}
              >
                {paymentAction}
              </Button>
            </div>
          )}
        </div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-seam pt-4 @2xs:grid-cols-2">
          {describeEntered(loan, dueDates, accountName).map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-faded">{label}</dt>
              <dd className="wrap-anywhere tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {dueDates.length > 0 && (
          <DetailsPart heading="Payments">
            <DueDateList dueDates={dueDates} />
          </DetailsPart>
        )}
        <DetailsPart heading="History" ref={historySection}>
          <LoanHistory
            loan={loan}
            history={history}
            accounts={accounts}
            onDelete={onDeletePayment}
          />
        </DetailsPart>
      </div>
    </Panel>
  );
}

interface DetailsPartProps {
  heading: string;
  /** Lets code, but not Tab, move focus to this part. */
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
}

function DetailsPart({ heading, ref, children }: DetailsPartProps) {
  const headingId = useId();
  return (
    <div
      ref={ref}
      role="group"
      aria-labelledby={headingId}
      tabIndex={ref ? -1 : undefined}
      className="border-t border-seam pt-4"
    >
      <h3 id={headingId} className="pb-2 font-semibold">
        {heading}
      </h3>
      {children}
    </div>
  );
}
