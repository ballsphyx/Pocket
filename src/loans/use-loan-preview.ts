import { previewLoan } from "../api/commands";
import type { LoanInput, LoanPreview } from "../api/types";
import { usePreview } from "../components/use-preview";

export function useLoanPreview(input: LoanInput): LoanPreview | null {
  return usePreview(input, previewLoan);
}
