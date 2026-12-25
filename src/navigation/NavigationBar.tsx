import type { Ref } from "react";
import type { Look, Mode, Theme } from "../api/types";
import { Button } from "../components/Button";
import { LineIcon } from "../components/LineIcon";
import { PocketMark } from "../components/PocketMark";
import { Tooltip } from "../components/Tooltip";
import { LOAN_ICON } from "../loans/describe-loan";
import { LookToggles } from "../theme/LookToggles";
import { PAGE_NAMES, type Page } from "./pages";
import type { NavigationBarForm } from "./use-navigation-bar";

/**
 * Beside the page, the bar always has its full width. The strip is what is left when the rest is outside
 * the window. Over the page, the bar is as wide as the window.
 */
const FORM_CLASSES: Record<NavigationBarForm, string> = {
  full: "w-56 glass-side",
  strip: "w-56 -translate-x-40 glass-side",
  overPage: "w-full glass-side-cover",
  // It only becomes invisible once it has moved out of the window
  hidden: "invisible w-full -translate-x-full glass-side-cover",
};

/** What is in the bar. In the strip, it moves against the bar to stay in the window. */
const WIDTH_CLASSES: Record<NavigationBarForm, string> = {
  full: "w-56",
  strip: "w-16 translate-x-40",
  overPage: "w-full",
  hidden: "w-full",
};

const PAGE_BUTTONS: { page: Page; icon: string }[] = [
  // A house with a door
  { page: "home", icon: "M2.25 7.25 8 2.5l5.75 4.75v6.25H2.25zM6.25 13.5V9.75h3.5v3.75" },
  // One arrow into the pocket and one out of it, like those that mark entries
  { page: "incomeExpense", icon: "M7.5 3.5l-5 5M2.5 4.5v4h4M8.5 12.5l5-5M9.5 7.5h4v4" },
  // A wallet
  {
    page: "accounts",
    icon: "M2.25 4.75v7.5a1.25 1.25 0 0 0 1.25 1.25h9a1.25 1.25 0 0 0 1.25-1.25V7a1.25 1.25 0 0 0-1.25-1.25H3.25a1 1 0 0 1-1-1 1.75 1.75 0 0 1 1.75-1.75h7.5v2.75M11 9.6h.01",
  },
  // A pie chart with one slice pulled out
  { page: "budget", icon: "M7 3.25a5.25 5.25 0 1 0 5.75 5.75H7zM9.75 1.75v4.5h4.5a4.5 4.5 0 0 0-4.5-4.5z" },
  { page: "loans", icon: LOAN_ICON },
];

interface NavigationBarProps {
  form: NavigationBarForm;
  /** The page that is open. */
  page: Page;
  /** Collapses or expands the bar. */
  onToggle: () => void;
  onChoosePage: (page: Page) => void;
  look: Look;
  /** The parts of the look on screen that could not be saved. */
  unsavedParts: (keyof Look)[];
  onSwitchMode: (mode: Mode) => void;
  onSwitchTheme: (theme: Theme) => void;
  /** Receives the part of the bar that is out of reach while it is hidden. */
  ref?: Ref<HTMLElement>;
  /** Receives the button that collapses and expands the bar. */
  button?: Ref<HTMLButtonElement>;
}

/**
 * The way to every page. It fills the left side of a wide window, and covers a narrow one when it is open.
 *
 * The Pocket name and the bar's button lie on the bar instead of inside it, because in a narrow window
 * they stay on screen, in its upper corners, when the bar slides away.
 */
export function NavigationBar({
  form,
  page,
  onToggle,
  onChoosePage,
  look,
  unsavedParts,
  onSwitchMode,
  onSwitchTheme,
  ref,
  button,
}: NavigationBarProps) {
  const isStrip = form === "strip";
  const isExpanded = form === "full" || form === "overPage";
  const isWindowNarrow = form === "overPage" || form === "hidden";

  return (
    <>
      <header
        // Beside the strip it lies over the page, which has to stay in reach
        className={`absolute top-0 left-0 z-20 flex h-17 items-center justify-between px-3 ${isWindowNarrow ? "w-full" : "w-56"} ${isStrip ? "pointer-events-none *:pointer-events-auto" : ""}`}
      >
        <Tooltip text="Go to home page" side={isStrip ? "right" : "below"}>
          <Button
            variant="brand"
            accessibleName="Pocket, go to home page"
            isCurrentPage={page === "home"}
            onClick={() => onChoosePage("home")}
          >
            <PocketMark />
            <span className={isStrip ? "sr-only" : "text-lg font-semibold tracking-tight"}>
              Pocket
            </span>
          </Button>
        </Tooltip>
        {/* In the strip, it is below the Pocket name */}
        <div className={`sliding ${isStrip ? "-translate-x-40 translate-y-12" : ""}`}>
          <Tooltip
            text={isExpanded ? "Collapse navigation bar" : "Expand navigation bar"}
            side={isStrip ? "right" : "belowFromRight"}
          >
            <Button
              ref={button}
              variant="icon"
              accessibleName="Navigation bar"
              isExpanded={isExpanded}
              onClick={onToggle}
            >
              <BarIcon />
            </Button>
          </Tooltip>
        </div>
      </header>
      <nav
        ref={ref}
        aria-label="Main"
        inert={form === "hidden"}
        // It lies above the page, because its tooltips reach over it
        className={`absolute inset-y-0 left-0 z-10 sliding ${FORM_CLASSES[form]}`}
      >
        <div
          // In the strip, it moves down to make room for the button above it
          className={`flex flex-col gap-1 px-3 pt-22 pb-3 sliding ${WIDTH_CLASSES[form]} ${isStrip ? "translate-y-8" : ""}`}
        >
          {PAGE_BUTTONS.map(({ page: buttonPage, icon }) => (
            <Tooltip key={buttonPage} text={isStrip ? PAGE_NAMES[buttonPage] : null} side="right">
              <Button
                variant="page"
                isCurrentPage={page === buttonPage}
                onClick={() => onChoosePage(buttonPage)}
              >
                <LineIcon path={icon} className="size-4.5" />
                <span className={isStrip ? "sr-only" : "whitespace-nowrap"}>
                  {PAGE_NAMES[buttonPage]}
                </span>
              </Button>
            </Tooltip>
          ))}
        </div>
        <div className={`absolute bottom-0 left-0 px-3 pb-3 sliding ${WIDTH_CLASSES[form]}`}>
          <LookToggles
            look={look}
            unsavedParts={unsavedParts}
            isIconOnly={isStrip}
            onSwitchMode={onSwitchMode}
            onSwitchTheme={onSwitchTheme}
          />
        </div>
      </nav>
    </>
  );
}

/** A window with a bar on its left side. */
function BarIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-4.5 fill-none stroke-current"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2.5" />
      <path d="M5.75 5.5v5" />
    </svg>
  );
}
