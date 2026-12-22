import type { ReactNode } from "react";

/** Says at once what went wrong, beside what it is about. */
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
