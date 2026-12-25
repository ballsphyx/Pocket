import type { Budget, Categories, CategoryOption, Loan } from "../api/types";
import { describeDueDate, describeLeft, STATUS_TEXTS } from "../loans/describe-loan";

/** What an expense can be planned for. */
export interface PlanOption extends CategoryOption {
  /** Shown after its label in the list. */
  details: string[];
}

/**
 * Every expense category, and then every loan that the user still has to pay, in the order in which they were
 * added. `saved` is the budget that is edited, whose loans are offered even when they are paid or deleted.
 */
export function listPlanOptions(
  categories: Categories,
  loans: Loan[],
  saved: Budget | undefined,
): PlanOption[] {
  const planned = saved?.plannedExpenses ?? [];
  const owed = loans.flatMap((loan) => {
    const { budgetCategory: option, status } = loan;
    const isOffered = status !== "paid" || planned.some(({ category }) => category === option?.key);
    return option && isOffered ? [{ ...option, details: describeOption(loan) }] : [];
  });
  const deleted = planned
    .filter(({ isLoanDeleted }) => isLoanDeleted)
    .map(({ category, label }) => ({ key: category, label, details: [] }));
  return [
    ...categories.expense.map((option) => ({ ...option, details: [] })),
    ...[...owed, ...deleted].sort((first, second) => readLoanId(first) - readLoanId(second)),
  ];
}

function describeOption(loan: Loan): string[] {
  const details = loan.status === "paid" ? [STATUS_TEXTS.paid] : [describeLeft(loan), describeDueDate(loan)];
  return details.filter((text) => text !== null);
}

/** From a key such as "loan-12". IDs follow the order in which loans were added. */
function readLoanId({ key }: CategoryOption): number {
  return Number(key.replace("loan-", ""));
}
