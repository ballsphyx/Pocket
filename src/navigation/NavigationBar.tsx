import type { Ref } from "react";
import { Button } from "../components/Button";
import { Tooltip } from "../components/Tooltip";
import { PAGE_NAMES, type Page } from "./pages";
import type { NavigationBarForm } from "./use-navigation-bar";

const OVER_PAGE = "absolute inset-y-0 left-0 w-56 glass-floating";

const FORM_CLASSES: Record<NavigationBarForm, string> = {
  full: "relative w-56 glass",
  strip: "relative w-16 glass",
  overPage: OVER_PAGE,
  // It only becomes invisible once it has moved out of the window
  hidden: `${OVER_PAGE} invisible -translate-x-full`,
};

interface NavigationBarProps {
  form: NavigationBarForm;
  /** The page that is open. */
  page: Page;
  onChoosePage: (page: Page) => void;
  ref?: Ref<HTMLElement>;
}

/** The way to every page except the home page. */
export function NavigationBar({ form, page, onChoosePage, ref }: NavigationBarProps) {
  const isStrip = form === "strip";
  const name = PAGE_NAMES.incomeExpense;

  return (
    <nav
      ref={ref}
      aria-label="Main"
      inert={form === "hidden"}
      // It lies above the page, because its tooltips reach over it
      className={`z-10 shrink-0 px-3 pt-5 pb-3 sliding ${FORM_CLASSES[form]}`}
    >
      <Tooltip text={isStrip ? name : null} side="right">
        <Button
          variant="page"
          isCurrentPage={page === "incomeExpense"}
          onClick={() => onChoosePage("incomeExpense")}
        >
          <IncomeExpenseIcon />
          <span className={isStrip ? "sr-only" : "whitespace-nowrap"}>{name}</span>
        </Button>
      </Tooltip>
    </nav>
  );
}

/** One arrow into the pocket and one out of it, like those that mark entries. */
function IncomeExpenseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-4.5 shrink-0 fill-none stroke-current"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M7.5 3.5l-5 5M2.5 4.5v4h4" />
      <path d="M8.5 12.5l5-5M9.5 7.5h4v4" />
    </svg>
  );
}
