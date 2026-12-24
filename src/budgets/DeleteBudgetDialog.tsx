import type { ComponentProps } from "react";
import type { Budget } from "../api/types";
import { DeleteDialog } from "../components/DeleteDialog";
import { formatDateRange } from "../format/date-time";

type DeleteBudgetDialogProps = Omit<ComponentProps<typeof DeleteDialog>, "noun" | "children"> & {
  budget: Budget;
};

/** Asks before a budget is deleted. */
export function DeleteBudgetDialog({ budget, ...dialog }: DeleteBudgetDialogProps) {
  return (
    <DeleteDialog noun="budget" {...dialog}>
      <p className="font-semibold wrap-anywhere">{budget.name}</p>
      <p>{formatDateRange(budget)}</p>
      <p className="mt-3">Your entries and balances will not change.</p>
    </DeleteDialog>
  );
}
