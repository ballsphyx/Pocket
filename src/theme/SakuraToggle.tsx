import type { Theme } from "../api/types";
import { ToggleSwitch } from "../components/ToggleSwitch";
import { Tooltip } from "../components/Tooltip";
import { ToggleIcon } from "./ToggleIcon";

/** A cherry blossom with five notched petals. */
const BLOSSOM_ICON =
  "M6.41 6.12C4.66 4.32 5.32 2.27 6.95 1.68L8 2.7L9.05 1.68C10.68 2.27 11.34 4.32 9.59 6.12C10.76 3.89 12.9 3.88 13.97 5.26L13.33 6.57L14.62 7.25C14.56 8.99 12.82 10.25 10.57 9.13C13.05 9.56 13.72 11.6 12.74 13.04L11.29 12.83L11.04 14.27C9.37 14.76 7.64 13.49 8 11C8.36 13.49 6.63 14.76 4.96 14.27L4.71 12.83L3.26 13.04C2.28 11.6 2.95 9.56 5.43 9.13C3.18 10.25 1.44 8.99 1.38 7.25L2.67 6.57L2.03 5.26C3.1 3.88 5.24 3.89 6.41 6.12zM8 8.3h.01";

interface SakuraToggleProps {
  theme: Theme;
  /** Whether the theme on screen could not be saved. */
  isUnsaved?: boolean;
  /** Shows only the blossom, and the rest in a tooltip. */
  isIconOnly?: boolean;
  /** The ID of the message that a choice was not saved. */
  messageId?: string;
  onSwitchTheme: (theme: Theme) => void;
}

/** Turns the pink theme on and off. The blossom is only filled while it is on. */
export function SakuraToggle({
  theme,
  isUnsaved = false,
  isIconOnly = false,
  messageId,
  onSwitchTheme,
}: SakuraToggleProps) {
  const isOn = theme === "sakura";
  const tooltip = isUnsaved ? "Sakura Mode (could not be saved)" : "Sakura Mode";

  return (
    <Tooltip text={isIconOnly ? tooltip : null} side="right">
      <ToggleSwitch
        label="Sakura Mode"
        icon={<ToggleIcon path={BLOSSOM_ICON} isFilled={isOn} isMarked={isUnsaved && isIconOnly} />}
        isIconOnly={isIconOnly}
        descriptionId={messageId}
        isOn={isOn}
        onChange={(isTurnedOn) => onSwitchTheme(isTurnedOn ? "sakura" : "standard")}
      />
    </Tooltip>
  );
}
