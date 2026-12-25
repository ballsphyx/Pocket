import type { ReactNode, RefObject } from "react";
import type { Overview } from "../api/types";
import { Button } from "../components/Button";
import { ErrorMessage } from "../components/ErrorMessage";
import { Panel } from "../components/Panel";
import type { OverviewState } from "./use-overview";

interface OverviewSectionProps {
  heading: string;
  /** Says that the page's content is loading. */
  loadingText: string;
  /** A button beside the heading. */
  action?: ReactNode;
  /** Passed on to the panel. */
  hasScrollStop?: boolean;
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
  hasScrollStop,
  state,
  section,
  onTryAgain,
  children,
}: OverviewSectionProps) {
  return (
    <Panel ref={section} heading={heading} action={action} hasScrollStop={hasScrollStop}>
      {state.status === "loading" && <p className="py-4 text-faded">{loadingText}</p>}
      {state.status === "failed" && (
        <div className="flex flex-col items-start gap-4 py-4">
          <ErrorMessage>{state.message}</ErrorMessage>
          <Button onClick={onTryAgain}>Try again</Button>
        </div>
      )}
      {state.status === "ready" && children(state.overview)}
    </Panel>
  );
}
