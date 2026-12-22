import { useId } from "react";
import type { EntryType } from "../api/types";
import { TYPE_LABELS } from "./describe-entry";

const TYPES: EntryType[] = ["expense", "income"];

interface EntryTypeSwitchProps {
  value: EntryType;
  onChange: (entryType: EntryType) => void;
}

export function EntryTypeSwitch({ value, onChange }: EntryTypeSwitchProps) {
  const groupName = useId();

  return (
    <fieldset>
      <legend className="mb-1 font-medium">Type</legend>
      <div className="grid grid-cols-2 rounded-control p-1 glass-field">
        {TYPES.map((type) => (
          <label
            key={type}
            className="flex min-h-10 cursor-pointer items-center justify-center rounded-option font-medium text-faded hover:text-ink has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              name={groupName}
              value={type}
              checked={type === value}
              onChange={() => onChange(type)}
              className="sr-only"
            />
            {TYPE_LABELS[type]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
