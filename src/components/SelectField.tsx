import { CONTROL_CLASSES, FieldFrame, type FieldProps } from "./FieldFrame";

interface SelectFieldProps extends FieldProps {
  /** Shown until something is chosen. Left out when something always is. */
  placeholder?: string;
  hint?: string;
  options: { key: string; label: string }[];
  /** The chosen option's key, or null for none. */
  value: string | null;
  onChange: (key: string | null) => void;
}

export function SelectField({
  placeholder,
  options,
  value,
  onChange,
  ...frameProps
}: SelectFieldProps) {
  return (
    <FieldFrame {...frameProps}>
      {(controlAttributes) => (
        <div className="relative">
          <select
            {...controlAttributes}
            value={value ?? ""}
            onChange={(event) => onChange(event.target.value || null)}
            className={`${CONTROL_CLASSES} appearance-none truncate pr-9`}
          >
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <svg
            aria-hidden="true"
            viewBox="0 0 12 8"
            className="pointer-events-none absolute top-1/2 right-3 w-3 -translate-y-1/2 fill-none stroke-accent stroke-2"
          >
            <path d="m1 1 5 5 5-5" />
          </svg>
        </div>
      )}
    </FieldFrame>
  );
}
