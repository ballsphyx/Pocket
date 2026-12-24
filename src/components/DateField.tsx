import { type Ref, useId, useImperativeHandle, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CONTROL_CLASSES, FieldLabel, useFieldNotes } from "./FieldFrame";

/**
 * Read instead of a half-filled value. A browser reports a half-filled field as empty, which would
 * silently save something else. Rust rejects this text, together with every other invalid field.
 */
const INCOMPLETE = "incomplete";

export interface DateFieldHandle {
  read: () => string;
  /** Replaces what the field shows, without calling `onChange`. "" clears it. */
  write: (value: string) => void;
}

interface DateFieldProps {
  label: string;
  type?: "date" | "time";
  /** `YYYY-MM-DD` for a date and `HH:MM` for a time, or "" for none. */
  initialValue?: string;
  /** Called when the value changes. A field that becomes half filled is not always noticed. */
  onChange: () => void;
  required?: boolean;
  error?: string;
  /** For fields that have their hint and error together, instead of an `error` of their own. */
  sharedNotes?: { isInvalid: boolean; describedBy: string | undefined };
  ref: Ref<DateFieldHandle>;
}

/**
 * The browser's own field for a date or a time. It holds the value itself, because only the browser knows
 * when it is half filled.
 */
export function DateField({
  label,
  type = "date",
  initialValue = "",
  onChange,
  required = false,
  error,
  sharedNotes,
  ref,
}: DateFieldProps) {
  // Only a new field shows exactly what it starts with: half-filled parts stay when a value is set
  const [start, setStart] = useState({ version: 0, value: initialValue });
  const [isEmpty, setIsEmpty] = useState(initialValue === "");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const { describedBy, notes } = useFieldNotes({ error });

  useImperativeHandle(ref, () => ({
    read: () => (input.current?.validity.badInput ? INCOMPLETE : (input.current?.value ?? "")),
    write(value) {
      // On screen at once, so that it can be read
      flushSync(() => {
        setStart(({ version }) => ({ version: version + 1, value }));
        setIsEmpty(value === "");
      });
    },
  }));

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <FieldLabel htmlFor={id} text={label} required={required} />
      <input
        key={start.version}
        ref={input}
        id={id}
        type={type}
        defaultValue={start.value}
        onChange={(event) => {
          setIsEmpty(event.target.value === "");
          onChange();
        }}
        required={required}
        aria-invalid={sharedNotes?.isInvalid ?? error !== undefined}
        aria-describedby={sharedNotes?.describedBy ?? describedBy}
        data-empty={isEmpty || undefined}
        className={CONTROL_CLASSES}
      />
      {notes}
    </div>
  );
}
