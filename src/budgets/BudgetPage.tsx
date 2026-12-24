import { type RefObject, useState } from "react";
import type { Budget, Categories } from "../api/types";
import { Button } from "../components/Button";
import { OverviewSection } from "../entries/OverviewSection";
import type { OverviewState } from "../entries/use-overview";
import { BudgetRow } from "./BudgetRow";

interface BudgetPageProps {
  /** Null until they are loaded. */
  categories: Categories | null;
  state: OverviewState;
  section: RefObject<HTMLElement | null>;
  /** The budgets that were added since the page was opened. */
  addedIds: number[];
  onTryAgain: () => void;
  onAdd: () => void;
  onEdit: (budget: Budget) => void;
  onCopy: (budget: Budget) => void;
  onDelete: (budget: Budget) => void;
}

/** Every budget, in the order given, with how it is going. */
export function BudgetPage({
  categories,
  state,
  section,
  addedIds,
  onTryAgain,
  onAdd,
  ...actions
}: BudgetPageProps) {
  return (
    <div className="flex h-full flex-col">
      <OverviewSection
        heading="Budgets"
        loadingText="Loading your budgets…"
        action={
          // The form needs the categories and presets
          categories &&
          state.status === "ready" && (
            <Button variant="primary" onClick={onAdd}>
              Add budget
            </Button>
          )
        }
        state={state}
        section={section}
        onTryAgain={onTryAgain}
      >
        {({ budgets }) =>
          budgets.length === 0 ? (
            <p className="py-4 text-faded">
              You have no budgets yet. Add one to plan what you want to spend.
            </p>
          ) : (
            categories && (
              <BudgetList
                budgets={budgets}
                categories={categories}
                addedIds={addedIds}
                {...actions}
              />
            )
          )
        }
      </OverviewSection>
    </div>
  );
}

interface BudgetListProps
  extends Pick<BudgetPageProps, "addedIds" | "onEdit" | "onCopy" | "onDelete"> {
  /** At least one. */
  budgets: Budget[];
  categories: Categories;
}

function BudgetList({
  budgets,
  categories,
  addedIds,
  onEdit,
  onCopy,
  onDelete,
}: BudgetListProps) {
  /** The one that was first when the list appeared. It shows its categories even if it moves later. */
  const [firstId] = useState(budgets[0]?.id);
  /** Whether the categories are shown, for each budget where the user has changed that. */
  const [choices, setChoices] = useState<Record<number, boolean>>({});

  return (
    // The space at the end is for the tooltips of the last row
    <ul className="divide-y divide-seam pb-4">
      {budgets.map((budget) => {
        const isShown = choices[budget.id] ?? (budget.id === firstId || addedIds.includes(budget.id));
        return (
          <BudgetRow
            key={budget.id}
            budget={budget}
            categories={categories}
            areCategoriesShown={isShown}
            onToggleCategories={() => setChoices({ ...choices, [budget.id]: !isShown })}
            onEdit={() => onEdit(budget)}
            onCopy={() => onCopy(budget)}
            onDelete={() => onDelete(budget)}
          />
        );
      })}
    </ul>
  );
}
