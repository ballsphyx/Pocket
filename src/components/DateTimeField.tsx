import { type Ref, useId, useImperativeHandle, useRef, useState } from "react";
import { Button } from "./Button";
import { CONTROL_CLASSES, FieldLabel, useFieldNotes } from "./FieldFrame";

/**
 * Sent instead of a half-filled value. A browser reports a half-filled field as empty, which would
 * silently save the current time. Rust rejects this text, together with every other invalid field.
 */
const INCOMPLETE = "incomplete";

export interface DateTimeValue {
  /** `YYYY-MM-DD`, or "" for none. */
  date: string;
  /** `HH:MM`, or "" for none. */
  time: string;
}

const NO_VALUE: DateTimeValue = { date: "", time: "" };

export interface DateTimeFieldHandle {
  read: () => DateTimeValue;
  clear: () => void;
}

interface DateTimeFieldProps {
  initialValue?: DateTimeValue;
  /** Called when a value changes. A field that becomes half filled is not always noticed. */
  onChange: () => void;
  hint: string;
  error?: string;
  ref: Ref<DateTimeFieldHandle>;
}

/**
 * A date and a time that belong together. The browser's own fields hold the values, because only
 * they know when one is half filled.
 */
export function DateTimeField({
  initialValue = NO_VALUE,
  onChange,
  hint,
  error,
  ref,
}: DateTimeFieldProps) {
  // Only a new field is sure to be empty: setting "" leaves half-filled parts in place
  const [start, setStart] = useState({ version: 0, value: initialValue });
  const date = useRef<HTMLInputElement>(null);
  const time = useRef<HTMLInputElement>(null);
  const { describedBy, notes } = useFieldNotes({ hint, error });

  function clear() {
    setStart(({ version }) => ({ version: version + 1, value: NO_VALUE }));
  }

  useImperativeHandle(ref, () => ({
    read: () => ({ date: readControl(date.current), time: readControl(time.current) }),
    clear,
  }));

  const sharedProps = { onChange, isInvalid: error !== undefined, describedBy };

  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="sr-only">Date and time</legend>
      <div key={start.version} className="grid grid-cols-2 gap-3">
        <NativeField
          {...sharedProps}
          ref={date}
          label="Date"
          type="date"
          initialValue={start.value.date}
        />
        <NativeField
          {...sharedProps}
          ref={time}
          label="Time"
          type="time"
          initialValue={start.value.time}
        />
      </div>
      {notes}
      <div className="-mx-3">
        <Button
          variant="quiet"
          onClick={() => {
            clear();
            onChange();
          }}
        >
          Clear date and time
        </Button>
      </div>
    </fieldset>
  );
}

interface NativeFieldProps {
  label: string;
  type: "date" | "time";
  initialValue: string;
  onChange: () => void;
  isInvalid: boolean;
  describedBy: string | undefined;
  ref: Ref<HTMLInputElement>;
}

function NativeField({
  label,
  type,
  initialValue,
  onChange,
  isInvalid,
  describedBy,
  ref,
}: NativeFieldProps) {
  const [isEmpty, setIsEmpty] = useState(initialValue === "");
  const id = useId();

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <FieldLabel htmlFor={id} text={label} />
      <input
        ref={ref}
        id={id}
        type={type}
        defaultValue={initialValue}
        onChange={(event) => {
          setIsEmpty(event.target.value === "");
          onChange();
        }}
        aria-invalid={isInvalid}
        aria-describedby={describedBy}
        data-empty={isEmpty || undefined}
        className={CONTROL_CLASSES}
      />
    </div>
  );
}

function readControl(control: HTMLInputElement | null): string {
  return control?.validity.badInput ? INCOMPLETE : (control?.value ?? "");
}
