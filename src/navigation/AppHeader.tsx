import type { Ref } from "react";
import { Button } from "../components/Button";
import { PocketMark } from "../components/PocketMark";
import { Tooltip } from "../components/Tooltip";
import type { Page } from "./pages";

interface AppHeaderProps {
  /** The page that is open. */
  page: Page;
  isBarExpanded: boolean;
  onToggleBar: () => void;
  onChoosePage: (page: Page) => void;
  /** Receives the button that collapses and expands the navigation bar. */
  barButton?: Ref<HTMLButtonElement>;
}

/** Stays at the top of every page. */
export function AppHeader({
  page,
  isBarExpanded,
  onToggleBar,
  onChoosePage,
  barButton,
}: AppHeaderProps) {
  return (
    // Its tooltips reach over the page below
    <header className="relative z-10 flex items-center gap-2 p-3">
      <Tooltip
        text={isBarExpanded ? "Collapse navigation bar" : "Expand navigation bar"}
        side="below"
      >
        <Button
          ref={barButton}
          variant="icon"
          accessibleName="Navigation bar"
          isExpanded={isBarExpanded}
          onClick={onToggleBar}
        >
          <MenuIcon />
        </Button>
      </Tooltip>
      <Tooltip text="Go to home page" side="below">
        <Button
          variant="brand"
          accessibleName="Pocket, go to home page"
          isCurrentPage={page === "home"}
          onClick={() => onChoosePage("home")}
        >
          <PocketMark />
          <span className="text-lg font-semibold tracking-tight">Pocket</span>
        </Button>
      </Tooltip>
    </header>
  );
}

function MenuIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-4.5 fill-none stroke-current"
      strokeWidth="1.5"
      strokeLinecap="round"
    >
      <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
    </svg>
  );
}
