import { useId, useState } from "react";
import type { Mode } from "../api/types";
import { ToggleRow } from "../components/ToggleRow";
import { Tooltip } from "../components/Tooltip";
import { ToggleIcon } from "./ToggleIcon";

const NAMES: Record<Mode, string> = { dark: "Dark Mode", light: "Light Mode" };

const ICONS: Record<Mode, string> = {
  // A crescent moon
  dark: "M13.5 9.6A5.75 5.75 0 1 1 6.4 2.5a4.6 4.6 0 0 0 7.1 7.1z",
  // A sun with eight rays
  light:
    "M8 5.25a2.75 2.75 0 1 0 0 5.5a2.75 2.75 0 0 0 0-5.5zM8 1.25v1.25M8 13.5v1.25M1.25 8h1.25M13.5 8h1.25M3.23 3.23l.88.88M11.89 11.89l.88.88M12.77 3.23l-.88.88M4.11 11.89l-.88.88",
};

interface ModeToggleProps {
  mode: Mode;
  /** Whether the mode on screen could not be saved. */
  isUnsaved?: boolean;
  /** Shows only the moon or the sun, and the rest in a tooltip. */
  isIconOnly?: boolean;
  /** The ID of the message that a choice was not saved. */
  messageId?: string;
  onSwitchMode: (mode: Mode) => void;
}

/**
 * Switches between dark and light, and always names the mode that is on. That is why it is not a switch for screen
 * readers: "Dark Mode, off" would contradict itself. Both ends of its track are a mode, so it is solid in both.
 */
export function ModeToggle({
  mode,
  isUnsaved = false,
  isIconOnly = false,
  messageId,
  onSwitchMode,
}: ModeToggleProps) {
  const descriptionId = useId();
  const [announcement, setAnnouncement] = useState("");
  const other = mode === "dark" ? "light" : "dark";
  const tooltip = isUnsaved ? `${NAMES[mode]} (could not be saved)` : NAMES[mode];

  return (
    <>
      <span id={descriptionId} hidden>
        This mode is on. Switches to {NAMES[other]}.
      </span>
      {/* Not every screen reader says a name again when it changes */}
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
      <Tooltip text={isIconOnly ? tooltip : null} side="right">
        <ToggleRow
          text={NAMES[mode]}
          icon={<ToggleIcon path={ICONS[mode]} isMarked={isUnsaved && isIconOnly} />}
          isIconOnly={isIconOnly}
          descriptionIds={messageId ? `${descriptionId} ${messageId}` : descriptionId}
          isSolid
          knobSide={mode === "dark" ? "left" : "right"}
          onPress={() => {
            setAnnouncement(`${NAMES[other]} is on`);
            onSwitchMode(other);
          }}
        />
      </Tooltip>
    </>
  );
}
