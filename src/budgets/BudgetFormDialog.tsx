import type { ComponentProps, RefObject } from "react";
import { FormDialog } from "../components/FormDialog";
import { BudgetForm } from "./BudgetForm";

type BudgetFormDialogProps = Omit<ComponentProps<typeof BudgetForm>, "onCancel" | "ref"> & {
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
};

/** The form for a new, copied, or saved budget, over the page. */
export function BudgetFormDialog({ onClose, fallbackFocus, ...form }: BudgetFormDialogProps) {
  return (
    <FormDialog
      title={form.budget && !form.isCopy ? "Edit budget" : "New budget"}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      {(ref, onCancel) => <BudgetForm ref={ref} {...form} onCancel={onCancel} />}
    </FormDialog>
  );
}
