import type { ReactNode } from "react";
import { Button } from "./Button";
import { ErrorMessage } from "./ErrorMessage";
import type { useForm } from "./use-form";

interface FormProps {
  state: Pick<ReturnType<typeof useForm>, "form" | "isSaving" | "failureMessage" | "handleSubmit">;
  saveLabel: string;
  /** Adds a "Cancel" button. */
  onCancel?: () => void;
  /** The fields. */
  children: ReactNode;
}

/** The fields of a form, above what went wrong and the buttons to save and cancel. */
export function Form({ state, saveLabel, onCancel, children }: FormProps) {
  const { form, isSaving, failureMessage, handleSubmit } = state;
  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {children}
      {failureMessage !== null && <ErrorMessage>{failureMessage}</ErrorMessage>}
      <Button type="submit" variant="primary" disabled={isSaving}>
        {saveLabel}
      </Button>
      {onCancel && (
        <Button onClick={onCancel} disabled={isSaving}>
          Cancel
        </Button>
      )}
    </form>
  );
}
