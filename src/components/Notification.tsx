import { type ReactNode, useEffect, useState } from "react";

/** Set by the design rules. */
const VISIBLE_MILLISECONDS = 5_000;

export interface NotificationContent {
  /** Different for every notification, so that the same text is announced again. */
  id: number;
  /** What happened, such as "Successfully logged". */
  title: string;
  /** What it happened to. */
  details?: ReactNode;
}

interface NotificationProps {
  notification: NotificationContent | null;
}

/**
 * Confirms a finished action for a while, on screen and to screen readers. It appears in the middle of
 * the top of the window, clear of the navigation: below the Pocket name in a narrow window, and between
 * margins wider than the bar in a wide one. It floats over the page without moving it, and lets clicks
 * through to what is behind it.
 */
export function Notification({ notification }: NotificationProps) {
  const [expiredId, setExpiredId] = useState<number | null>(null);

  useEffect(() => {
    if (notification === null) {
      return;
    }
    const timer = setTimeout(() => setExpiredId(notification.id), VISIBLE_MILLISECONDS);
    return () => clearTimeout(timer);
  }, [notification]);

  // The element stays when it is empty, because screen readers only announce changes inside one
  // that they already know
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-x-0 top-17 z-20 flex justify-center px-4 pt-5 md:top-0 md:px-60"
    >
      {notification !== null && notification.id !== expiredId && (
        <p
          key={notification.id}
          className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-3 rounded-panel px-5 py-3 font-medium wrap-anywhere glass-notification"
        >
          <span>{notification.title}</span> {notification.details}
        </p>
      )}
    </div>
  );
}
