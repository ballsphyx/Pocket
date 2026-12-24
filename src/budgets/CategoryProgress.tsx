import type { PlannedExpense } from "../api/types";
import { UsageBar } from "../components/UsageBar";
import { formatPesos } from "../format/peso";
import { describeOver, describeShare } from "./describe-budget";

interface CategoryProgressProps {
  /** The name of its category. */
  label: string;
  planned: PlannedExpense;
}

/** How much of one planned expense is spent and left, as an item of a list. */
export function CategoryProgress({
  label,
  planned: { plannedCentavos, spentCentavos, leftCentavos },
}: CategoryProgressProps) {
  return (
    <li className="flex min-w-0 flex-col gap-1 wrap-anywhere tabular-nums">
      <div className="flex flex-wrap justify-between gap-x-4">
        <p className="font-medium">{label}</p>
        {leftCentavos < 0 ? (
          <p className="font-medium text-danger">{describeOver(leftCentavos)}</p>
        ) : (
          <p className="font-medium">{formatPesos(leftCentavos)} left</p>
        )}
      </div>
      <UsageBar usedCentavos={spentCentavos} ofCentavos={plannedCentavos} />
      <p className="text-sm text-faded">
        {describeShare(spentCentavos, plannedCentavos, "spent")}
      </p>
    </li>
  );
}
