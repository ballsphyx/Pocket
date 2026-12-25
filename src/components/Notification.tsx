import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "./Button";
import { LineIcon } from "./LineIcon";
import { Tooltip } from "./Tooltip";

/** Set by the design rules. */
const VISIBLE_MILLISECONDS = 5_000;

export interface NotificationContent {
  /** Different for every notification, so that the same text is announced again. */
  id: number;
  /** What happened, such as "Successfully logged". */
  title: string;
  /** What it happened to. */
  details?: ReactNode;
  /** A button that opens what it is about. */
  action?: {
    /** For screen readers, because the button only shows an icon. */
    name: string;
    tooltip: string;
    onPress: () => void;
  };
}

interface NotificationProps {
  notification: NotificationContent | null;
  /** Gets focus when the button has it and disappears. */
  fallbackFocus?: RefObject<HTMLElement | null>;
}

/** Points to the right. */
const OPEN_ICON = "M6 3.5 10.5 8 6 12.5";

/**
 * Confirms a finished action for a while, on screen and to screen readers. It appears in the middle of
 * the top of the window, clear of the navigation: below the Pocket name in a narrow window, and between
 * margins wider than the bar in a wide one. It floats over the page without moving it, and lets clicks
 * through to what is behind it, except for those on its button.
 */
export function Notification({ notification, fallbackFocus }: NotificationProps) {
  const [expiredId, setExpiredId] = useState<number | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const shown = notification !== null && notification.id !== expiredId ? notification : null;

  useEffect(() => {
    if (notification === null) {
      return;
    }
    const timer = setTimeout(() => {
      const hadFocus = button.current !== null && button.current === document.activeElement;
      flushSync(() => setExpiredId(notification.id));
      if (hadFocus) {
        fallbackFocus?.current?.focus({ preventScroll: true });
      }
    }, VISIBLE_MILLISECONDS);
    return () => clearTimeout(timer);
  }, [notification, fallbackFocus]);

  // The element for the text stays when it is empty, because screen readers only announce changes inside one
  // that they already know. The button is beside it, so that it is not announced
  return (
    <div className="pointer-events-none absolute inset-x-0 top-17 z-20 flex justify-center px-4 pt-5 md:top-0 md:px-60">
      <div
        className={
          shown ? "flex min-w-0 items-center gap-2 rounded-panel px-5 py-3 glass-notification" : ""
        }
      >
        <div role="status" className="min-w-0">
          {shown && (
            <p
              key={shown.id}
              className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-3 font-medium wrap-anywhere"
            >
              <span>{shown.title}</span> {shown.details}
            </p>
          )}
        </div>
        {shown?.action && (
          <div className="pointer-events-auto -my-2 -mr-3 shrink-0">
            <Tooltip text={shown.action.tooltip} side="belowFromRight">
              <Button
                ref={button}
                variant="plainIcon"
                accessibleName={shown.action.name}
                onClick={shown.action.onPress}
              >
                <LineIcon path={OPEN_ICON} className="size-5" />
              </Button>
            </Tooltip>
          </div>
        )}
      </div>
    </div>
  );
}
