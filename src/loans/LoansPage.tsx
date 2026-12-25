import { type RefObject, useRef } from "react";
import { flushSync } from "react-dom";
import type { Loan, LoanEntry } from "../api/types";
import { Button } from "../components/Button";
import { OverviewSection } from "../entries/OverviewSection";
import type { OverviewState } from "../entries/use-overview";
import { LoanDetailsView } from "./LoanDetailsView";
import { LoanRow } from "./LoanRow";

interface LoansPageProps {
  state: OverviewState;
  section: RefObject<HTMLElement | null>;
  onTryAgain: () => void;
  onAdd: () => void;
  /** Shows the details of a loan. */
  onOpen: (loan: Loan) => void;
  /** Shows the list again. */
  onClose: () => void;
  onPay: (loan: Loan) => void;
  onEdit: (loan: Loan) => void;
  onDelete: (loan: Loan) => void;
  onDeletePayment: (payment: LoanEntry) => void;
  /** Around the history of the open loan. Lets code move focus to it. */
  historySection: RefObject<HTMLDivElement | null>;
}

/**
 * Every loan in the order given, or the details of the one that is open. Only the content scrolls, so that the
 * buttons above it stay in reach.
 */
export function LoansPage({
  state,
  section,
  onTryAgain,
  onAdd,
  onOpen,
  onClose,
  onDeletePayment,
  historySection,
  ...actions
}: LoansPageProps) {
  /** The buttons that open the listed loans, by ID. */
  const openButtons = useRef(new Map<number, HTMLButtonElement>());
  const openLoan = state.status === "ready" ? state.overview.openLoan : null;

  /** Focus moves to the same loan in the list, which scrolls it into view. */
  function handleBack(id: number) {
    flushSync(onClose);
    (openButtons.current.get(id) ?? section.current)?.focus();
  }

  if (state.status === "ready" && openLoan) {
    const { id } = openLoan.loan;
    return (
      <div className="flex h-full flex-col">
        {/* A new element for each loan starts at the top */}
        <LoanDetailsView
          key={id}
          details={openLoan}
          accounts={state.overview.accounts}
          section={section}
          onBack={() => handleBack(id)}
          onDeletePayment={onDeletePayment}
          historySection={historySection}
          {...actions}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <OverviewSection
        heading="Loans"
        loadingText="Loading your loans…"
        action={
          state.status === "ready" && (
            <Button variant="primary" onClick={onAdd}>
              Add loan
            </Button>
          )
        }
        state={state}
        section={section}
        onTryAgain={onTryAgain}
      >
        {({ loans }) =>
          loans.length === 0 ? (
            <p className="py-4 text-faded">
              You have no loans yet. Add one to keep track of what you owe and what others owe you.
            </p>
          ) : (
            // The space at the end is for the tooltips of the last row
            <ul className="divide-y divide-seam pb-4">
              {loans.map((loan) => (
                <LoanRow
                  key={loan.id}
                  ref={(button) => {
                    if (button) {
                      openButtons.current.set(loan.id, button);
                    }
                    return () => {
                      openButtons.current.delete(loan.id);
                    };
                  }}
                  loan={loan}
                  onOpen={onOpen}
                  {...actions}
                />
              ))}
            </ul>
          )
        }
      </OverviewSection>
    </div>
  );
}
