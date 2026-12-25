import { type ComponentProps, type RefObject, useId, useState } from "react";
import type { LoanKind } from "../api/types";
import { FormDialog } from "../components/FormDialog";
import { ToggleSwitch } from "../components/ToggleSwitch";
import { LoanForm } from "./LoanForm";

type LoanFormDialogProps = Omit<
  ComponentProps<typeof LoanForm>,
  "kind" | "onChangeKind" | "isScheduled" | "reasonId" | "onCancel" | "ref"
> & {
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
};

/** The form for a new or saved loan, over the page, with the switch for scheduled payments at its top right. */
export function LoanFormDialog({ onClose, fallbackFocus, ...form }: LoanFormDialogProps) {
  const { loan } = form;
  const [kind, setKind] = useState<LoanKind>(loan?.kind ?? "installment");
  const [isScheduled, setIsScheduled] = useState(
    loan?.kind === "borrowed" && loan.paymentCount !== null,
  );
  const [switchMessage, setSwitchMessage] = useState("");
  const reasonId = useId();
  const hasOnlyName = loan?.hasPayments === true;
  const hasSwitch = kind === "borrowed" && form.accounts.length > 0 && !hasOnlyName;

  function changeSchedule(isOn: boolean) {
    setIsScheduled(isOn);
    setSwitchMessage(
      isOn
        ? "Now also asks for the number of payments and how often."
        : "No longer asks for the number of payments and how often.",
    );
  }

  return (
    <FormDialog
      title={loan ? "Edit loan" : "New loan"}
      descriptionId={hasOnlyName ? reasonId : undefined}
      control={
        hasSwitch && (
          <>
            <ToggleSwitch label="Scheduled payments" isOn={isScheduled} onChange={changeSchedule} />
            {/* Focus stays on the switch, so only this says that the fields at the end have changed */}
            <p aria-live="polite" className="sr-only">
              {switchMessage}
            </p>
          </>
        )
      }
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      {(ref, onCancel) => (
        <LoanForm
          ref={ref}
          {...form}
          kind={kind}
          onChangeKind={(newKind) => {
            setKind(newKind);
            setSwitchMessage("");
          }}
          isScheduled={isScheduled}
          reasonId={reasonId}
          onCancel={onCancel}
        />
      )}
    </FormDialog>
  );
}
