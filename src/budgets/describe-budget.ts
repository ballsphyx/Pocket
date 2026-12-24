import type { Budget, BudgetPreset, Categories } from "../api/types";
import { formatDateRange } from "../format/date-time";
import { formatPesos } from "../format/peso";

/** A sheet with lines. */
export const BUDGET_ICON = "M3.5 2.5h9v11h-9zM6 5.75h4M6 8h4M6 10.25h2.5";

export const PRESET_LABELS: Record<BudgetPreset["key"], string> = {
  week: "1 week",
  halfMonth: "Half a month",
  month: "1 month",
  year: "1 year",
};

export const STATUS_LABELS: Record<Budget["status"], string> = {
  current: "Current",
  upcoming: "Upcoming",
  ended: "Ended",
};

/** The dates, the number of days, and, for a current budget, how many of them are left. */
export function describeTime(budget: Budget): string[] {
  const texts = [formatDateRange(budget), describeDayCount(budget.dayCount)];
  if (budget.daysLeft !== null) {
    texts.push(budget.daysLeft === 1 ? "Last day" : `${describeDayCount(budget.daysLeft)} left`);
  }
  return texts;
}

export function describeDayCount(dayCount: number): string {
  return `${dayCount} ${dayCount === 1 ? "day" : "days"}`;
}

/** Such as "₱4,500.00 of ₱6,000.00 spent". */
export function describeShare(centavos: number, ofCentavos: number, verb: "spent" | "received"): string {
  return `${formatPesos(centavos)} of ${formatPesos(ofCentavos)} ${verb}`;
}

/** `leftCentavos` is less than zero. */
export function describeOver(leftCentavos: number): string {
  return `Over by ${formatPesos(-leftCentavos)}`;
}

export function describePlanned(plannedCentavos: number): string {
  return `Planned: ${formatPesos(plannedCentavos)}`;
}

export function describeLeftToPlan(leftToPlanCentavos: number): string {
  if (leftToPlanCentavos === 0) {
    return "Everything is planned";
  }
  return leftToPlanCentavos > 0
    ? `${formatPesos(leftToPlanCentavos)} left to plan`
    : `${formatPesos(-leftToPlanCentavos)} more than your expected income`;
}

export function findExpenseLabel(categories: Categories, category: string): string {
  return categories.expense.find(({ key }) => key === category)?.label ?? category;
}
