import type { Budget } from "../api/types";
import { Button } from "../components/Button";
import { ListRow } from "../components/ListRow";
import { RowActions } from "../components/RowActions";
import { formatDateRange } from "../format/date-time";
import { BudgetTime } from "./BudgetTime";
import { BudgetTotals } from "./BudgetTotals";
import { CategoryProgress } from "./CategoryProgress";
import { BUDGET_ICON, describePlanned, STATUS_LABELS } from "./describe-budget";
import { DueNotPlanned } from "./DueNotPlanned";

interface BudgetRowProps {
  budget: Budget;
  areCategoriesShown: boolean;
  onToggleCategories: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onAddDueLoans: () => void;
}

/** One budget with how it is going, and with what can be done with it. */
export function BudgetRow({
  budget,
  areCategoriesShown,
  onToggleCategories,
  onEdit,
  onCopy,
  onDelete,
  onAddDueLoans,
}: BudgetRowProps) {
  const toggleText = areCategoriesShown ? "Hide categories" : "Show categories";

  return (
    <ListRow icon={BUDGET_ICON}>
      <div className="flex justify-between gap-4">
        <h3 className="min-w-0 font-medium wrap-anywhere">{budget.name}</h3>
        <p className="shrink-0 text-sm text-faded">{STATUS_LABELS[budget.status]}</p>
      </div>
      <BudgetTime budget={budget} />
      <BudgetTotals budget={budget} />
      {budget.dueNotPlanned.length > 0 && <DueNotPlanned budget={budget} onAdd={onAddDueLoans} />}
      <div className="-ml-3 flex flex-wrap items-center justify-between gap-x-4">
        <Button
          variant="quiet"
          accessibleName={`${toggleText}, ${budget.name}`}
          isExpanded={areCategoriesShown}
          onClick={onToggleCategories}
        >
          {toggleText}
        </Button>
        <RowActions
          details={`${budget.name}, ${formatDateRange(budget)}`}
          onEdit={onEdit}
          onCopy={onCopy}
          onDelete={onDelete}
        />
      </div>
      {areCategoriesShown && (
        // The space above is where the tooltips of the actions appear
        <div className="flex flex-col gap-3 pt-7">
          <p className="wrap-anywhere tabular-nums">{describePlanned(budget.plannedCentavos)}</p>
          <ul className="flex flex-col gap-3">
            {budget.plannedExpenses.map((planned) => (
              <CategoryProgress key={planned.category} planned={planned} />
            ))}
          </ul>
        </div>
      )}
    </ListRow>
  );
}
