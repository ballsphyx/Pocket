import { useEffect, useState } from "react";
import { previewBudget } from "../api/commands";
import type { BudgetInput, BudgetPreview } from "../api/types";

/** What Rust works out from the values of the form, again after every change. Null until the first answer. */
export function useBudgetPreview(input: BudgetInput): BudgetPreview | null {
  const [preview, setPreview] = useState<BudgetPreview | null>(null);
  // The input is a new object whenever the form is drawn, but only its values matter
  const values = JSON.stringify(input);

  useEffect(() => {
    let isOutdated = false;
    void previewBudget(JSON.parse(values) as BudgetInput).then((result) => {
      if (result.ok && !isOutdated) {
        setPreview(result.value);
      }
    });
    return () => {
      isOutdated = true;
    };
  }, [values]);

  return preview;
}
