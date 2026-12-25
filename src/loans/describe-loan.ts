import type { Interval, Loan, LoanDueDate, LoanKind } from "../api/types";
import { formatDate } from "../format/date-time";
import { formatPesos } from "../format/peso";

/** A hand that holds a coin. */
export const LOAN_ICON =
  "M9.5 1.75a2.25 2.25 0 1 0 0 4.5 2.25 2.25 0 0 0 0-4.5zM1.75 9.25h2.5l1.75-.75h3a1.25 1.25 0 0 1 0 2.5H7M9.75 10.75l3-1.5a1.1 1.1 0 0 1 1 1.95L9.5 13.75H4.25l-2.5-1";

export const KIND_TEXTS: Record<LoanKind, string> = {
  installment: "Installment · You owe",
  borrowed: "Borrowed · You owe",
  lent: "Lent · Owed to you",
};

/** An open loan needs no word for it. */
export const STATUS_TEXTS: Record<Loan["status"], string | null> = {
  open: null,
  overdue: "Overdue",
  paid: "Paid",
};

export const INTERVAL_LABELS: Record<Interval, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

/** Nothing for a paid loan. */
export function describeDueDate({ status, nextDueDate }: Loan): string | null {
  if (nextDueDate !== null) {
    return `Due ${formatDate(nextDueDate)}`;
  }
  return status === "paid" ? null : "No due date";
}

/** The number of payments, or the amount for a loan without scheduled payments. */
export function describePaid(loan: Loan): string {
  return describePaidCount(loan) ?? describePaidAmount(loan);
}

/** Such as "3/12 paid". Null without scheduled payments. */
export function describePaidCount({ paidCount, paymentCount }: Loan): string | null {
  return paymentCount === null ? null : `${paidCount}/${paymentCount} paid`;
}

export function describePaidAmount({ paidCentavos, totalCentavos }: Loan): string {
  return `${formatPesos(paidCentavos)} of ${formatPesos(totalCentavos)} paid`;
}

export function describeLeft({ leftCentavos }: Loan): string {
  return `${formatPesos(leftCentavos)} left`;
}

/** Such as "Next: ₱1,500.00 due Apr 15, 2027". Null without a due date. */
export function describeNextPayment({ nextDueDate, nextPaymentCentavos }: Loan): string | null {
  return nextDueDate === null || nextPaymentCentavos === null
    ? null
    : `Next: ${formatPesos(nextPaymentCentavos)} due ${formatDate(nextDueDate)}`;
}

/** Null when there were none. */
export function describePaidBefore({ paidBeforeCount }: Loan): string | null {
  if (paidBeforeCount === 0) {
    return null;
  }
  const payments = paidBeforeCount === 1 ? "1 payment was" : `${paidBeforeCount} payments were`;
  return `${payments} made before you added this loan.`;
}

/** Everything that was entered in the form, except for the name, as pairs of a label and a value. */
export function describeEntered(
  { kind, amountCentavos, date, paymentCount, interval }: Loan,
  dueDates: LoanDueDate[],
  accountName: string,
): [label: string, value: string][] {
  const amount = formatPesos(amountCentavos);
  const intervalLabel = interval === null ? "" : INTERVAL_LABELS[interval];
  if (kind === "installment") {
    const [first] = dueDates;
    return [
      ["Bill", amount],
      ["Total payments", String(paymentCount)],
      ["First due date", first ? formatDate(first.date) : ""],
      ["Interval", intervalLabel],
    ];
  }
  const values: [string, string][] = [
    ["Amount", amount],
    ["Account", accountName],
    [kind === "lent" ? "Date lent" : "Date borrowed", date === null ? "" : formatDate(date)],
  ];
  if (paymentCount !== null) {
    values.push(["Number of payments", String(paymentCount)], ["How often", intervalLabel]);
  }
  return values;
}

/** What deleting something does to an account, such as "GCash will have ₱3,000.00 less." */
export function describeUndoneChange(accountName: string, centavos: number): string {
  return `${accountName} will have ${formatPesos(Math.abs(centavos))} ${centavos < 0 ? "less" : "more"}.`;
}

/** What recording a payment is called, on its button and its form. */
export function describePaymentAction({ kind }: Loan): string {
  return kind === "lent" ? "Record money received" : "Record payment";
}
