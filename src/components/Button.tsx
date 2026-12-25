import type { MouseEvent, ReactNode, Ref } from "react";

/** What all of them share, except for a card and the name of a row. */
const CONTROL_CLASSES = "min-h-10 rounded-control py-2 font-medium";

const VARIANT_CLASSES = {
  primary: `${CONTROL_CLASSES} bg-accent px-4 text-canvas hover:bg-accent-hover`,
  secondary: `${CONTROL_CLASSES} px-4 glass-control`,
  danger: `${CONTROL_CLASSES} bg-danger-solid px-4 text-on-danger hover:bg-danger-solid-hover`,
  /** For actions that few people need, so that they do not compete with the main one. */
  quiet: `${CONTROL_CLASSES} px-3 text-sm underline decoration-outline underline-offset-4 hover:bg-control-hover`,
  /** Shows only an icon, so it needs an accessible name. */
  icon: `${CONTROL_CLASSES} flex w-10 items-center justify-center glass-control`,
  /** The same without glass, for actions that repeat in every row of a list. */
  plainIcon: `${CONTROL_CLASSES} flex w-10 items-center justify-center text-faded hover:bg-control-hover hover:text-ink`,
  /** Opens a page from the navigation bar. Its text never sticks out while the bar expands. */
  page: `${CONTROL_CLASSES} flex w-full items-center gap-3 overflow-clip px-2.5 text-left`,
  /** The app's name, which is also a way to the home page. */
  brand: `${CONTROL_CLASSES} flex items-center gap-2 px-2 hover:bg-control-hover focus-visible:bg-control-hover`,
  /** A whole card, which fills the space it is given. It looks like any other glass until it is pointed at. */
  card: "flex size-full flex-col rounded-panel p-4 text-left glass hover:border-outline hover:bg-card-hover",
  /**
   * The name of a row in a list. The area that can be pressed is the whole row, which has to be `relative`, and
   * other buttons in it have to be above that area. It shows any focus, because code can move focus to it.
   */
  row: "rounded-control text-left font-medium wrap-anywhere after:absolute after:inset-0 focus:outline-2 focus:outline-offset-2 focus:outline-accent",
};

/** The selected option is solid, as the design rules require. */
const PAGE_CLASSES = {
  current: "bg-accent text-canvas hover:bg-accent-hover",
  other: "hover:bg-control-hover",
};

interface ButtonProps {
  children: ReactNode;
  type?: "button" | "submit";
  variant?: keyof typeof VARIANT_CLASSES;
  disabled?: boolean;
  /** Replaces the visible text for screen readers. It must contain that text, if there is any. */
  accessibleName?: string;
  /** For a button that opens a page: whether that page is open. */
  isCurrentPage?: boolean;
  /** For a button that collapses and expands something: whether that is expanded. */
  isExpanded?: boolean;
  onClick?: () => void;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  children,
  type = "button",
  variant = "secondary",
  disabled = false,
  accessibleName,
  isCurrentPage = false,
  isExpanded,
  onClick,
  ref,
}: ButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    // On macOS, clicking a button does not focus it. Dialogs return focus to whatever had it, so
    // without this it would be lost.
    event.currentTarget.focus();
    onClick?.();
  }

  const pageClasses =
    variant === "page" ? PAGE_CLASSES[isCurrentPage ? "current" : "other"] : "";

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      aria-label={accessibleName}
      aria-current={isCurrentPage ? "page" : undefined}
      aria-expanded={isExpanded}
      onClick={handleClick}
      className={`disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${pageClasses}`}
    >
      {children}
    </button>
  );
}
