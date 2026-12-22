import { type FormEvent, type Ref, useImperativeHandle, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Categories, CommandError, Entry, EntryInput, Field } from "../api/types";
import { AmountField } from "../components/AmountField";
import { Button } from "../components/Button";
import { DateTimeField, type DateTimeFieldHandle } from "../components/DateTimeField";
import { SelectField } from "../components/SelectField";
import { ErrorMessage } from "../components/StatusMessage";
import { TextField } from "../components/TextField";
import { formatAmount } from "../format/peso";
import { getErrorMessage, TYPE_LABELS } from "./describe-entry";
import { EntryTypeSwitch } from "./EntryTypeSwitch";

/** The values this form keeps. The date and time stay in their own field until saving. */
type FormValues = Omit<EntryInput, "date" | "time">;

const EMPTY_INPUT: EntryInput = {
  entryType: "expense",
  amount: "",
  category: null,
  note: "",
  date: "",
  time: "",
};

type FieldMessages = Partial<Record<Field, string>>;

export interface EntryFormHandle {
  isSaving: boolean;
  /** Whether saving now would change anything. */
  hasChanges: () => boolean;
}

interface EntryFormProps {
  categories: Categories;
  /** The entry to edit. Without one, the form is for a new entry. */
  entry?: Entry;
  /** Saves the values, and returns the error if that fails. */
  onSave: (input: EntryInput) => Promise<CommandError | null>;
  /** Adds a "Cancel" button. */
  onCancel?: () => void;
  ref?: Ref<EntryFormHandle>;
}

/** The form for a new entry or, when it is given an entry, for editing that one. */
export function EntryForm({ categories, entry, onSave, onCancel, ref }: EntryFormProps) {
  const [startInput] = useState(() => (entry ? readEntryInput(entry) : EMPTY_INPUT));
  const { date, time, ...startValues } = startInput;
  const [values, setValues] = useState<FormValues>(startValues);
  const [fieldMessages, setFieldMessages] = useState<FieldMessages>({});
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const amountField = useRef<HTMLInputElement>(null);
  const dateTimeField = useRef<DateTimeFieldHandle>(null);

  function readInput(): EntryInput {
    return { ...values, ...(dateTimeField.current?.read() ?? { date, time }) };
  }

  useImperativeHandle(ref, () => ({
    isSaving,
    hasChanges: () => !hasSameValues(readInput(), startInput),
  }));

  function changeValues(field: Field, changes: Partial<FormValues>) {
    setValues((current) => ({ ...current, ...changes }));
    showFieldMessage(field, undefined);
  }

  function showFieldMessage(field: Field, message: string | undefined) {
    setFieldMessages((current) => ({ ...current, [field]: message }));
  }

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
      if (error === null) {
        setValues(startValues);
        dateTimeField.current?.clear();
      } else if (error.kind === "validation") {
        setFieldMessages(
          Object.fromEntries(error.fields.map(({ field, message }) => [field, message])),
        );
      } else {
        setFailureMessage(`Not saved. ${getErrorMessage(error)}`);
      }
    });
    if (error === null) {
      amountField.current?.focus();
    } else {
      findControlToFix(form.current)?.focus();
    }
  }

  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <EntryTypeSwitch
        value={values.entryType}
        onChange={(entryType) => changeValues("category", { entryType, category: null })}
      />
      <AmountField
        ref={amountField}
        label="Amount"
        required
        value={values.amount}
        onChange={(amount) => changeValues("amount", { amount })}
        onPasteRefused={(message) => showFieldMessage("amount", message)}
        error={fieldMessages.amount}
      />
      <SelectField
        label="Category"
        placeholder="Choose a category"
        required
        options={categories[values.entryType]}
        value={values.category}
        onChange={(category) => changeValues("category", { category })}
        error={fieldMessages.category}
      />
      <TextField
        label="Note"
        hint="Up to 500 characters."
        multiline
        value={values.note}
        onChange={(note) => changeValues("note", { note })}
        error={fieldMessages.note}
      />
      <DateTimeField
        ref={dateTimeField}
        initialValue={{ date, time }}
        hint={
          entry
            ? "Leave both empty to keep the current date and time."
            : "Leave both empty to use the time of saving."
        }
        onChange={() => showFieldMessage("dateTime", undefined)}
        error={fieldMessages.dateTime}
      />
      {failureMessage !== null && <ErrorMessage>{failureMessage}</ErrorMessage>}
      <Button type="submit" variant="primary" disabled={isSaving}>
        Save {entry ? "changes" : TYPE_LABELS[values.entryType].toLowerCase()}
      </Button>
      {onCancel && (
        <Button onClick={onCancel} disabled={isSaving}>
          Cancel
        </Button>
      )}
    </form>
  );
}

/** What the form shows for a saved entry. */
function readEntryInput(entry: Entry): EntryInput {
  const [date = "", time = ""] = entry.occurredAt.split("T");
  return {
    entryType: entry.entryType,
    amount: formatAmount(entry.amountCentavos),
    category: entry.category,
    note: entry.note ?? "",
    date,
    time,
  };
}

function hasSameValues(first: EntryInput, second: EntryInput): boolean {
  const names = Object.keys(first) as (keyof EntryInput)[];
  return names.every((name) => first[name] === second[name]);
}

/** The first invalid field, or the save button if every field is valid. */
function findControlToFix(form: HTMLFormElement | null): HTMLElement | null | undefined {
  return (
    form?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    form?.querySelector<HTMLElement>('[type="submit"]')
  );
}
