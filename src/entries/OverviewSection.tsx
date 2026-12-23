import type { ReactNode, RefObject } from "react";
import type { Overview } from "../api/types";
import { Button } from "../components/Button";
import { ErrorMessage } from "../components/ErrorMessage";
import type { OverviewState } from "./use-overview";

interface OverviewSectionProps {
  heading: string;
  /** Says that the page's content is loading. */
  loadingText: string;
  /** A button beside the heading. */
  action?: ReactNode;
  state: OverviewState;
  /** The `section` of `useOverview`, which moves focus here when it would be lost. */
  section: RefObject<HTMLElement | null>;
  onTryAgain: () => void;
  /** Shows the list once it is ready. */
  children: (overview: Overview) => ReactNode;
}

/** A panel with entries or accounts, or with what there is to say while they cannot be shown. */
export function OverviewSection({
  heading,
  loadingText,
  action,
  state,
  section,
  onTryAgain,
  children,
}: OverviewSectionProps) {
  return (
    <section
      ref={section}
      aria-label={heading}
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-panel glass"
    >
      <div className="flex min-h-18 items-center justify-between gap-4 border-b border-seam px-4 py-3 md:px-6">
        <h2 className="text-lg font-semibold">{heading}</h2>
        {action}
      </div>
      {/* Where the page has a fixed height, only the list scrolls, so that the button above them
          stays in reach */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 md:px-6">
        {state.status === "loading" && <p className="py-4 text-faded">{loadingText}</p>}
        {state.status === "failed" && (
          <div className="flex flex-col items-start gap-4 py-4">
            <ErrorMessage>{state.message}</ErrorMessage>
            <Button onClick={onTryAgain}>Try again</Button>
          </div>
        )}
        {state.status === "ready" && children(state.overview)}
      </div>
    </section>
  );
}
