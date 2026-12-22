import type { MouseEvent, ReactNode, Ref } from "react";

const VARIANT_CLASSES = {
  primary: "bg-ink px-4 text-canvas hover:bg-ink-hover",
  secondary: "px-4 glass-control",
  danger: "bg-danger-solid px-4 text-ink hover:bg-danger-solid-hover",
  /** For actions that few people need, so that they do not compete with the main one. */
  quiet:
    "px-3 text-sm underline decoration-outline underline-offset-4 hover:bg-control-hover",
};

interface ButtonProps {
  children: ReactNode;
  type?: "button" | "submit";
  variant?: keyof typeof VARIANT_CLASSES;
  disabled?: boolean;
  /** Replaces the visible text for screen readers. It must contain that text. */
  accessibleName?: string;
  onClick?: () => void;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  children,
  type = "button",
  variant = "secondary",
  disabled = false,
  accessibleName,
  onClick,
  ref,
}: ButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    // On macOS, clicking a button does not focus it. Dialogs return focus to whatever had it, so
    // without this it would be lost.
    event.currentTarget.focus();
    onClick?.();
  }

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      aria-label={accessibleName}
      onClick={handleClick}
      className={`min-h-10 rounded-control py-2 font-medium disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]}`}
    >
      {children}
    </button>
  );
}
