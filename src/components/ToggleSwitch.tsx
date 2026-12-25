import type { ReactNode } from "react";
import { ToggleRow } from "./ToggleRow";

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
  isIconOnly,
  descriptionId,
  isOn,
  onChange,
}: ToggleSwitchProps) {
  return (
    <ToggleRow
      text={label}
      icon={icon}
      isIconOnly={isIconOnly}
      descriptionIds={descriptionId}
      isOn={isOn}
      isSolid={isOn}
      knobSide={isOn ? "right" : "left"}
      onPress={() => onChange(!isOn)}
    />
  );
}
