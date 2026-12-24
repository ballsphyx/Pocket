import { type Ref, useImperativeHandle, useRef } from "react";
import { Button } from "./Button";
import { DateField, type DateFieldHandle } from "./DateField";
import { useFieldNotes } from "./FieldFrame";

export interface DateTimeValue {
  /** `YYYY-MM-DD`, or "" for none. */
  date: string;
  /** `HH:MM`, or "" for none. */
  time: string;
}

const NO_VALUE: DateTimeValue = { date: "", time: "" };

export interface DateTimeFieldHandle {
  read: () => DateTimeValue;
}

interface DateTimeFieldProps {
  initialValue?: DateTimeValue;
  /** Called when a value changes. A field that becomes half filled is not always noticed. */
  onChange: () => void;
  hint: string;
  error?: string;
  ref: Ref<DateTimeFieldHandle>;
}

/** A date and a time that belong together. */
export function DateTimeField({
  initialValue = NO_VALUE,
  onChange,
  hint,
  error,
  ref,
}: DateTimeFieldProps) {
  const date = useRef<DateFieldHandle>(null);
  const time = useRef<DateFieldHandle>(null);
  const { describedBy, notes } = useFieldNotes({ hint, error });

  useImperativeHandle(ref, () => ({
    read: () => ({ date: date.current?.read() ?? "", time: time.current?.read() ?? "" }),
  }));

  const sharedProps = { onChange, sharedNotes: { isInvalid: error !== undefined, describedBy } };

  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="sr-only">Date and time</legend>
      <div className="grid grid-cols-2 gap-3">
        <DateField {...sharedProps} ref={date} label="Date" initialValue={initialValue.date} />
        <DateField
          {...sharedProps}
          ref={time}
          label="Time"
          type="time"
          initialValue={initialValue.time}
        />
      </div>
      {notes}
      <div className="-mx-3">
        <Button
          variant="quiet"
          onClick={() => {
            date.current?.write("");
            time.current?.write("");
            onChange();
          }}
        >
          Clear date and time
        </Button>
      </div>
    </fieldset>
  );
}
