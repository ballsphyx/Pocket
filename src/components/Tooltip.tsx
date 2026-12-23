import { type FocusEvent, type ReactNode, useEffect, useState } from "react";

/** The padding fills the gap, so that the pointer can move onto the tooltip without leaving it. */
const SIDE_CLASSES = {
  below: "top-full left-0 pt-1",
  belowFromRight: "top-full right-0 pt-1",
  right: "top-1/2 left-full -translate-y-1/2 pl-4",
};

interface TooltipProps {
  /** Without a text, there is no tooltip. */
  text: string | null;
  side: keyof typeof SIDE_CLASSES;
  /** The control it is about, which must have a name of its own for screen readers. */
  children: ReactNode;
}

/** Shows a short text beside a control that is pointed at or has keyboard focus. */
export function Tooltip({ text, side, children }: TooltipProps) {
  const [isPointedAt, setIsPointedAt] = useState(false);
  const [hasKeyboardFocus, setHasKeyboardFocus] = useState(false);
  const isShown = text !== null && (isPointedAt || hasKeyboardFocus);

  useEffect(() => {
    if (!isShown) {
      return;
    }
    // Escape has to work wherever the focus is, and may close something else as well
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsPointedAt(false);
        setHasKeyboardFocus(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isShown]);

  function handleFocus(event: FocusEvent) {
    // Clicking also moves focus, but should not leave a tooltip behind
    setHasKeyboardFocus(event.target.matches(":focus-visible"));
  }

  return (
    <span
      className="relative flex"
      onPointerEnter={() => setIsPointedAt(true)}
      onPointerLeave={() => setIsPointedAt(false)}
      onFocus={handleFocus}
      onBlur={() => setHasKeyboardFocus(false)}
    >
      {children}
      {isShown && (
        <span className={`absolute ${SIDE_CLASSES[side]}`}>
          <span
            role="tooltip"
            className="block rounded-control px-2.5 py-0.5 text-sm whitespace-nowrap glass-notification"
          >
            {text}
          </span>
        </span>
      )}
    </span>
  );
}
