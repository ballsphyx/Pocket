import { type ReactNode, useEffect, useState } from "react";

/** Longer than the 5 seconds that FR-010 requires, to leave time for reading. */
const VISIBLE_MILLISECONDS = 8_000;

export interface Message {
  /** Different for every message, so that the same text is announced again. */
  id: number;
  text: string;
}

/** Confirms a finished action for a while, on screen and to screen readers. */
export function StatusMessage({ message }: { message: Message | null }) {
  const [expiredId, setExpiredId] = useState<number | null>(null);

  useEffect(() => {
    if (message === null) {
      return;
    }
    const timer = setTimeout(() => setExpiredId(message.id), VISIBLE_MILLISECONDS);
    return () => clearTimeout(timer);
  }, [message]);

  // The element stays when it is empty, because screen readers only announce changes inside one
  // that they already know
  return (
    <div role="status">
      {message !== null && message.id !== expiredId && (
        <p
          key={message.id}
          className="border-x-0 border-b-0 px-4 py-3 text-center font-medium glass"
        >
          {message.text}
        </p>
      )}
    </div>
  );
}

/** Says at once what went wrong. */
export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-control border border-danger bg-danger-tint px-3 py-2 wrap-anywhere text-ink"
    >
      {children}
    </p>
  );
}
