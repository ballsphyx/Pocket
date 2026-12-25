import type { ReactNode } from "react";

interface ToggleRowProps {
  text: string;
  /** Goes before the text. The toggle is then a row that fills its space, like the button of a page. */
  icon?: ReactNode;
  /** Hides everything but the icon, which then has to show the state. */
  isIconOnly?: boolean;
  /** The IDs of texts elsewhere that screen readers get as its description. */
  descriptionIds?: string;
  /** Makes it a switch, which is on or off. Without this, it is a button. */
  isOn?: boolean;
  /** Whether its track is filled in, like every selected option. */
  isSolid: boolean;
  /** The end of the track where the knob is. */
  knobSide: "left" | "right";
  onPress: () => void;
}

/** What every toggle looks like: its text, and a track with a knob at its end. */
export function ToggleRow({
  text,
  icon,
  isIconOnly = false,
  descriptionIds,
  isOn,
  isSolid,
  knobSide,
  onPress,
}: ToggleRowProps) {
  return (
    <button
      type="button"
      role={isOn === undefined ? undefined : "switch"}
      aria-checked={isOn}
      aria-describedby={descriptionIds}
      onClick={(event) => {
        // On macOS, clicking a button does not focus it
        event.currentTarget.focus();
        onPress();
      }}
      className={`flex min-h-10 cursor-pointer items-center rounded-control font-medium ${icon ? "w-full gap-3 px-2.5 hover:bg-control-hover" : "gap-2"}`}
    >
      {icon && (
        <span aria-hidden="true" className="shrink-0">
          {icon}
        </span>
      )}
      {icon ? (
        <span className={isIconOnly ? "sr-only" : "grow text-left whitespace-nowrap"}>{text}</span>
      ) : (
        text
      )}
      {!isIconOnly && (
        <span
          aria-hidden="true"
          className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 ${knobSide === "right" ? "justify-end" : ""} ${isSolid ? "border-accent bg-accent" : "border-outline bg-field"}`}
        >
          <span className={`size-4.5 rounded-full ${isSolid ? "bg-canvas" : "bg-outline"}`} />
        </span>
      )}
    </button>
  );
}
