import { LineIcon } from "../components/LineIcon";

interface ToggleIconProps {
  path: string;
  isFilled?: boolean;
  /** Marks a choice that could not be saved, where there is no room for words. */
  isMarked: boolean;
}

/** The icon of a toggle for the look. */
export function ToggleIcon({ path, isFilled, isMarked }: ToggleIconProps) {
  return (
    <span className="relative block">
      <LineIcon path={path} isFilled={isFilled} className="size-4.5" />
      {isMarked && (
        <span
          data-testid="unsaved-mark"
          className="absolute -top-1.5 -right-1.5 size-2 rounded-full bg-danger"
        />
      )}
    </span>
  );
}
