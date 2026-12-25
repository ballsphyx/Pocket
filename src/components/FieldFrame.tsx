import { type ReactNode, useId } from "react";

export const CONTROL_CLASSES =
  "w-full min-w-0 min-h-10 rounded-control px-3 py-2 glass-field aria-invalid:border-danger aria-invalid:outline-danger disabled:opacity-60";

/** What every field accepts, whatever kind of control it holds. */
export interface FieldProps {
  label: string;
  /** Leaves the label to screen readers, where everyone else can see what the field is for. */
  isLabelHidden?: boolean;
  required?: boolean;
  disabled?: boolean;
  error?: string;
}

/** Links a control to its label, hint, and error. */
interface ControlAttributes {
  id: string;
  required: boolean;
  disabled: boolean;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
}

interface FieldFrameProps extends FieldProps {
  hint?: string;
  /** The ID of a text elsewhere that also describes the control. */
  descriptionId?: string;
  children: (controlAttributes: ControlAttributes) => ReactNode;
}

/** The label, hint, and error around a control, so that every field looks and reads the same. */
export function FieldFrame({
  label,
  isLabelHidden = false,
  required = false,
  disabled = false,
  hint,
  descriptionId,
  error,
  children,
}: FieldFrameProps) {
  const id = useId();
  const { describedBy, notes } = useFieldNotes({ hint, error });

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <FieldLabel htmlFor={id} text={label} isHidden={isLabelHidden} required={required} />
      {children({
        id,
        required,
        disabled,
        "aria-invalid": error !== undefined,
        "aria-describedby": [describedBy, descriptionId].filter(Boolean).join(" ") || undefined,
      })}
      {notes}
    </div>
  );
}

interface FieldLabelProps {
  htmlFor: string;
  text: string;
  isHidden?: boolean;
  required?: boolean;
}

export function FieldLabel({
  htmlFor,
  text,
  isHidden = false,
  required = false,
}: FieldLabelProps) {
  return (
    <label htmlFor={htmlFor} className={isHidden ? "sr-only" : "font-medium"}>
      {text}
      {required && <RequiredMark />}
    </label>
  );
}

/** Screen readers already announce the control as required. */
export function RequiredMark() {
  return (
    <span aria-hidden="true" className="text-sm font-normal text-faded">
      {" "}
      (required)
    </span>
  );
}

/** The hint and error to show below a control, and the IDs that link the control to them. */
export function useFieldNotes({ hint, error }: { hint?: string; error?: string }) {
  const hintId = useId();
  const errorId = useId();
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;

  const notes = (
    <>
      {hint && (
        <p id={hintId} className="text-sm text-faded">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm wrap-anywhere text-danger">
          {error}
        </p>
      )}
    </>
  );
  return { describedBy, notes };
}
