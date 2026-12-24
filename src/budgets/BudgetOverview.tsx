import type { Budget, Categories } from "../api/types";
import { Button } from "../components/Button";
import { Panel } from "../components/Panel";
import { BudgetTime } from "./BudgetTime";
import { BudgetTotals } from "./BudgetTotals";
import { CategoryProgress } from "./CategoryProgress";
import { findExpenseLabel } from "./describe-budget";

interface BudgetOverviewProps {
  /** In the order given by Rust, where current ones come first. */
  budgets: Budget[];
  categories: Categories;
  /** Opens the page with all budgets, where they can be changed. */
  onGoToBudgets: () => void;
}

/** How the current budget that ends first is going, or where to add one. Nothing can be changed here. */
export function BudgetOverview({ budgets, categories, onGoToBudgets }: BudgetOverviewProps) {
  const [first] = budgets;

  if (first?.status !== "current") {
    return (
      <Panel heading="Budget">
        <div className="flex flex-col items-start gap-4 py-4">
          <p className="text-faded">You have no budget for today. Add one on the Budget page.</p>
          <Button onClick={onGoToBudgets}>Go to Budget</Button>
        </div>
      </Panel>
    );
  }
  const mostUsed = first.mostUsedCategories.flatMap((category) =>
    first.plannedExpenses.filter((planned) => planned.category === category),
  );

  return (
    <Panel
      heading="Budget"
      action={
        <Button accessibleName="See all budgets" onClick={onGoToBudgets}>
          See all
        </Button>
      }
    >
      <div className="flex flex-col gap-4 py-4">
        <div>
          <h3 className="truncate font-medium">{first.name}</h3>
          <BudgetTime budget={first} />
        </div>
        <BudgetTotals budget={first} />
        <ul className="flex flex-col gap-3">
          {mostUsed.map((planned) => (
            <CategoryProgress
              key={planned.category}
              label={findExpenseLabel(categories, planned.category)}
              planned={planned}
            />
          ))}
        </ul>
      </div>
    </Panel>
  );
}
