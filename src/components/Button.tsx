import type { MouseEvent, ReactNode, Ref } from "react";

const VARIANT_CLASSES = {
  primary: "bg-ink px-4 text-canvas hover:bg-ink-hover",
  secondary: "px-4 glass-control",
  danger: "bg-danger-solid px-4 text-ink hover:bg-danger-solid-hover",
  /** For actions that few people need, so that they do not compete with the main one. */
  quiet:
    "px-3 text-sm underline decoration-outline underline-offset-4 hover:bg-control-hover",
  /** Shows only an icon, so it needs an accessible name. */
  icon: "flex w-10 items-center justify-center glass-control",
  /** Opens a page from the navigation bar. Its text never sticks out while the bar expands. */
  page: "flex w-full items-center gap-3 overflow-clip px-2.5 text-left",
  /** The app's name, which is also a way to the home page. */
  brand:
    "flex items-center gap-2 px-2 hover:bg-control-hover focus-visible:bg-control-hover",
};

/** The selected option is solid white, as the design rules require. */
const PAGE_CLASSES = {
  current: "bg-ink text-canvas hover:bg-ink-hover",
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
      className={`min-h-10 rounded-control py-2 font-medium disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${pageClasses}`}
    >
      {children}
    </button>
  );
}
