import type { Budget } from "../api/types";
import { Button } from "../components/Button";
import { formatPesos } from "../format/peso";

interface DueNotPlannedProps {
  budget: Budget;
  onAdd: () => void;
}

/** The loans that are due on the days of a budget but not in it, and a way to add them. */
export function DueNotPlanned({ budget, onAdd }: DueNotPlannedProps) {
  return (
    <div className="flex flex-col items-start gap-1 pt-2">
      <p className="font-medium">Due and not planned:</p>
      <ul className="flex flex-col gap-1">
        {budget.dueNotPlanned.map(({ category, label, dueCentavos }) => (
          <li key={category} className="wrap-anywhere tabular-nums">
            {label} {formatPesos(dueCentavos)}
          </li>
        ))}
      </ul>
      <div className="py-1">
        <Button accessibleName={`Add to this budget, ${budget.name}`} onClick={onAdd}>
          Add to this budget
        </Button>
      </div>
    </div>
  );
}
