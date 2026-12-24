interface LineIconProps {
  /** Drawn with lines on a square of 16 by 16. */
  path: string;
  className?: string;
}

/** A small icon that only repeats what a text beside it, or the name of its button, says. */
export function LineIcon({ path, className = "" }: LineIconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={`shrink-0 fill-none stroke-current ${className}`}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
