interface ToggleSwitchProps {
  label: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

/** Turns one thing on or off at once. It is solid white when it is on, like every selected option. */
export function ToggleSwitch({ label, isOn, onChange }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      onClick={(event) => {
        // On macOS, clicking a button does not focus it
        event.currentTarget.focus();
        onChange(!isOn);
      }}
      className="flex min-h-10 cursor-pointer items-center gap-2 rounded-control font-medium"
    >
      {label}
      <span
        aria-hidden="true"
        className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 ${isOn ? "justify-end border-ink bg-ink" : "border-outline bg-field"}`}
      >
        <span className={`size-4.5 rounded-full ${isOn ? "bg-canvas" : "bg-outline"}`} />
      </span>
    </button>
  );
}
