import { type FormEvent, type Ref, useImperativeHandle, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getErrorMessage } from "../api/error-message";
import type { CommandError, Field } from "../api/types";

type FieldMessages = Partial<Record<Field, string>>;

/** What the dialog around a form has to know before it can close. */
export interface FormHandle {
  isSaving: boolean;
  /** Whether saving now would change anything. */
  hasChanges: () => boolean;
  /** What happens when the changes are discarded. */
  discardMessage: string;
}

interface FormOptions<Input extends object> {
  /** What the form shows at first. */
  startInput: Input;
  /** Reads what it shows now. */
  readInput: () => Input;
  /** Saves the values, and returns the error if that fails. */
  onSave: (input: Input) => Promise<CommandError | null>;
  discardMessage: string;
  ref?: Ref<FormHandle>;
}

/**
 * Saves the values of a form, once at a time. After a failure, it keeps them, says what is wrong, and
 * moves focus to what has to be fixed.
 */
export function useForm<Input extends object>({
  startInput,
  readInput,
  onSave,
  discardMessage,
  ref,
}: FormOptions<Input>) {
  const [fieldMessages, setFieldMessages] = useState<FieldMessages>({});
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useImperativeHandle(ref, () => ({
    isSaving,
    hasChanges: () => !hasSameValues(readInput(), startInput),
    discardMessage,
  }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSaving) {
      return;
    }
    setIsSaving(true);
    setFieldMessages({});
    setFailureMessage(null);

    const error = await onSave(readInput());

    // Focus can only move once the screen shows the result
    flushSync(() => {
      setIsSaving(false);
      if (error?.kind === "validation") {
        setFieldMessages(
          Object.fromEntries(error.fields.map(({ field, message }) => [field, message])),
        );
      } else if (error !== null) {
        setFailureMessage(`Not saved. ${getErrorMessage(error)}`);
      }
    });
    if (error !== null) {
      findControlToFix(form.current)?.focus();
    }
  }

  return {
    form,
    isSaving,
    failureMessage,
    fieldMessages,
    handleSubmit,
    showFieldMessage(field: Field, message: string) {
      setFieldMessages((current) => ({ ...current, [field]: message }));
    },
    clearFieldMessages(...fields: Field[]) {
      setFieldMessages((current) => ({
        ...current,
        ...Object.fromEntries(fields.map((field) => [field, undefined])),
      }));
    },
  };
}

function hasSameValues<Input extends object>(first: Input, second: Input): boolean {
  const names = Object.keys(first) as (keyof Input)[];
  return names.every((name) => first[name] === second[name]);
}

/** The first invalid field, or the save button if every field is valid. */
function findControlToFix(form: HTMLFormElement | null): HTMLElement | null | undefined {
  const invalid = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (invalid?.matches("fieldset")) {
    // A group cannot have focus itself, but the chosen or first of its choices can
    return (
      invalid.querySelector<HTMLElement>("input:checked") ??
      invalid.querySelector<HTMLElement>("input:enabled")
    );
  }
  return invalid ?? form?.querySelector<HTMLElement>('[type="submit"]');
}
