import { type FormEvent, type Ref, useImperativeHandle, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getErrorMessage } from "../api/error-message";
import type { CommandError, Field } from "../api/types";

/** A field or, for one in a list, the field and its row. */
type FieldKey = Field | `${Field}.${number}`;
type FieldMessages = Partial<Record<FieldKey, string>>;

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
          Object.fromEntries(
            error.fields.map(({ field, index, message }) => [
              index === undefined ? field : inRow(field, index),
              message,
            ]),
          ),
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
    showFieldMessage(field: FieldKey, message: string) {
      setFieldMessages((current) => ({ ...current, [field]: message }));
    },
    clearFieldMessages(...fields: FieldKey[]) {
      setFieldMessages((current) => ({
        ...current,
        ...Object.fromEntries(fields.map((field) => [field, undefined])),
      }));
    },
    /** For when a list gets or loses a row, because messages would then be beside the wrong one. */
    clearRowMessages() {
      setFieldMessages((current) =>
        Object.fromEntries(Object.entries(current).filter(([key]) => !key.includes("."))),
      );
    },
  };
}

/** Names a field in a row, counting from 0. */
export function inRow(field: Field, index: number): FieldKey {
  return `${field}.${index}`;
}

/** Compares everything that two inputs contain, also in their lists. */
function hasSameValues(first: unknown, second: unknown): boolean {
  if (!isObject(first) || !isObject(second)) {
    return first === second;
  }
  const names = Object.keys(first);
  return (
    names.length === Object.keys(second).length &&
    names.every((name) => hasSameValues(first[name], second[name]))
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** The first invalid field or button that has to be pressed first, or the save button if there is neither. */
function findControlToFix(form: HTMLFormElement | null): HTMLElement | null | undefined {
  const invalid = form?.querySelector<HTMLElement>('[aria-invalid="true"], [data-before-saving] button');
  if (invalid?.matches("fieldset")) {
    // A group cannot have focus itself, but the chosen or first of its choices can
    return (
      invalid.querySelector<HTMLElement>("input:checked") ??
      invalid.querySelector<HTMLElement>("input:enabled")
    );
  }
  return invalid ?? form?.querySelector<HTMLElement>('[type="submit"]');
}
