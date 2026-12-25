import type { ReactNode } from "react";

interface ToggleSwitchProps {
  label: string;
  /** Goes before the label. The switch is then a row that fills its space, like the button of a page. */
  icon?: ReactNode;
  /** Hides everything but the icon, which then has to show whether it is on. */
  isIconOnly?: boolean;
  /** The ID of a text elsewhere that screen readers get as its description. */
  descriptionId?: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

/** Turns one thing on or off at once. It is solid when it is on, like every selected option. */
export function ToggleSwitch({
  label,
  icon,
  isIconOnly = false,
  descriptionId,
  isOn,
  onChange,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-describedby={descriptionId}
      onClick={(event) => {
        // On macOS, clicking a button does not focus it
        event.currentTarget.focus();
        onChange(!isOn);
      }}
      className={`flex min-h-10 cursor-pointer items-center rounded-control font-medium ${icon ? "w-full gap-3 px-2.5 hover:bg-control-hover" : "gap-2"}`}
    >
      {icon && (
        <span aria-hidden="true" className="shrink-0">
          {icon}
        </span>
      )}
      {icon ? (
        <span className={isIconOnly ? "sr-only" : "grow text-left whitespace-nowrap"}>{label}</span>
      ) : (
        label
      )}
      {!isIconOnly && (
        <span
          aria-hidden="true"
          className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 ${isOn ? "justify-end border-accent bg-accent" : "border-outline bg-field"}`}
        >
          <span className={`size-4.5 rounded-full ${isOn ? "bg-canvas" : "bg-outline"}`} />
        </span>
      )}
    </button>
  );
}
