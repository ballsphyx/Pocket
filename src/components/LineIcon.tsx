interface LineIconProps {
  /** Drawn with lines on a square of 16 by 16. */
  path: string;
  /** Fills the shape in, which only looks right for a closed one. */
  isFilled?: boolean;
  className?: string;
}

/** A small icon that only repeats what a text beside it, or the name of its button, says. */
export function LineIcon({ path, isFilled = false, className = "" }: LineIconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={`shrink-0 stroke-current ${isFilled ? "fill-current" : "fill-none"} ${className}`}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
