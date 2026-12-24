import type { Budget } from "../api/types";
import { UsageBar } from "../components/UsageBar";
import { formatPesos } from "../format/peso";
import { describeOver, describeShare } from "./describe-budget";

/** What remains of the expected income of a budget, and what is spent and received. */
export function BudgetTotals({ budget }: { budget: Budget }) {
  const { expectedIncomeCentavos, spentCentavos, receivedCentavos } = budget;
  const { remainingCentavos, notPlannedCentavos } = budget;
  const amountClasses = "text-amount font-semibold";

  return (
    <div className="flex min-w-0 flex-col gap-1 wrap-anywhere tabular-nums">
      {remainingCentavos < 0 ? (
        <p className={`${amountClasses} text-danger`}>{describeOver(remainingCentavos)}</p>
      ) : (
        <div>
          <p className="text-sm text-faded">Remaining</p>
          <p className={amountClasses}>{formatPesos(remainingCentavos)}</p>
        </div>
      )}
      <div className="py-1">
        <UsageBar usedCentavos={spentCentavos} ofCentavos={expectedIncomeCentavos} />
      </div>
      <p>{describeShare(spentCentavos, expectedIncomeCentavos, "spent")}</p>
      {notPlannedCentavos > 0 && (
        <p className="text-sm text-faded">
          {formatPesos(notPlannedCentavos)} of this was not planned
        </p>
      )}
      <p>{describeShare(receivedCentavos, expectedIncomeCentavos, "received")}</p>
    </div>
  );
}
