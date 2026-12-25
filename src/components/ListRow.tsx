import type { ReactNode, Ref } from "react";
import { LineIcon } from "./LineIcon";

interface ListRowProps {
  /** The path of the icon at its start. */
  icon: string;
  iconColor?: string;
  /** Lets code, but not Tab, move focus to the row with `ref`. Screen readers then say this name. */
  focusName?: string;
  ref?: Ref<HTMLLIElement>;
  /** Whether a button with the variant `row` in it makes the whole row one that can be pressed. */
  isPressable?: boolean;
  children: ReactNode;
}

/**
 * Shows any focus, because browsers hide it after a mouse press. The outline is inside the row, where the edge
 * of the list cannot cut it off, and the row gets wider at both sides, so that it does not touch the content.
 */
const FOCUS_CLASSES =
  "rounded-control focus:-mx-2 focus:px-2 focus:outline-2 focus:-outline-offset-2 focus:outline-accent";

/** Wider than the content while it is pointed at, for the same reason. */
const PRESSABLE_CLASSES = "relative -mx-2 px-2 hover:bg-control-hover";

/** One item of a list, with an icon at its start. The same in every list, and with less space in a narrow panel. */
export function ListRow({
  icon,
  iconColor = "text-ink",
  focusName,
  ref,
  isPressable = false,
  children,
}: ListRowProps) {
  return (
    <li
      ref={ref}
      aria-label={focusName}
      tabIndex={focusName === undefined ? undefined : -1}
      className={`flex gap-2 py-4 @2xs:gap-3 ${focusName === undefined ? "" : FOCUS_CLASSES} ${isPressable ? PRESSABLE_CLASSES : ""}`}
    >
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-control glass"
      >
        <LineIcon path={icon} className={`size-4 ${iconColor}`} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </li>
  );
}
