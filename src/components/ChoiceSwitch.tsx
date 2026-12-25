import { useId } from "react";
import { RequiredMark, useFieldNotes } from "./FieldFrame";

/** Tailwind only finds class names that are written out. */
const COLUMN_CLASSES: Record<number, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
};

interface Choice<Key extends string> {
  key: Key;
  label: string;
  isDisabled?: boolean;
}

interface ChoiceSwitchProps<Key extends string> {
  label: string;
  /** Two or three choices, in the order shown. */
  choices: readonly Choice<Key>[];
  /** The chosen key, or null for none. */
  value: Key | null;
  onChange: (key: Key) => void;
  required?: boolean;
  /** Such as why a choice cannot be used. */
  hint?: string;
  error?: string;
}

/** A few choices beside each other, of which one can be chosen. */
export function ChoiceSwitch<Key extends string>({
  label,
  choices,
  value,
  onChange,
  required = false,
  hint,
  error,
}: ChoiceSwitchProps<Key>) {
  const groupName = useId();
  const { describedBy, notes } = useFieldNotes({ hint, error });

  return (
    <fieldset
      // Unlike a plain group, this can say that it is required or invalid
      role="radiogroup"
      aria-required={required}
      aria-invalid={error !== undefined}
      aria-describedby={describedBy}
      className="flex min-w-0 flex-col gap-1"
    >
      <legend className="mb-1 font-medium">
        {label}
        {required && <RequiredMark />}
      </legend>
      <div
        className={`grid rounded-control p-1 glass-field ${COLUMN_CLASSES[choices.length]} ${error === undefined ? "" : "border-danger"}`}
      >
        {choices.map(({ key, label: choiceLabel, isDisabled = false }) => (
          <label
            key={key}
            className="flex min-h-10 cursor-pointer items-center justify-center rounded-option font-medium text-faded hover:text-ink has-checked:bg-accent has-checked:text-canvas has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:opacity-60 has-disabled:hover:text-faded"
          >
            <input
              type="radio"
              name={groupName}
              value={key}
              checked={key === value}
              disabled={isDisabled}
              onChange={() => onChange(key)}
              className="sr-only"
            />
            {choiceLabel}
          </label>
        ))}
      </div>
      {notes}
    </fieldset>
  );
}
