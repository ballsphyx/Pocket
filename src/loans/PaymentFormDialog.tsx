import { type ComponentProps, type RefObject, useId } from "react";
import { FormDialog } from "../components/FormDialog";
import { describePaymentAction } from "./describe-loan";
import { PaymentForm } from "./PaymentForm";

type PaymentFormDialogProps = Omit<
  ComponentProps<typeof PaymentForm>,
  "summaryId" | "onCancel" | "ref"
> & {
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
};

/** The form for a payment, over the page. */
export function PaymentFormDialog({ onClose, fallbackFocus, ...form }: PaymentFormDialogProps) {
  const summaryId = useId();
  return (
    <FormDialog
      title={describePaymentAction(form.loan)}
      // Focus starts below it
      descriptionId={summaryId}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      {(ref, onCancel) => (
        <PaymentForm ref={ref} {...form} summaryId={summaryId} onCancel={onCancel} />
      )}
    </FormDialog>
  );
}
