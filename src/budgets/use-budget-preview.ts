import { previewBudget } from "../api/commands";
import type { BudgetInput, BudgetPreview } from "../api/types";
import { usePreview } from "../components/use-preview";

export function useBudgetPreview(input: BudgetInput): BudgetPreview | null {
  return usePreview(input, previewBudget);
}
