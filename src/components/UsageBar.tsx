interface UsageBarProps {
  usedCentavos: number;
  /** More than zero. */
  ofCentavos: number;
}

/**
 * How much of an amount is used. It is full and red when that is more than there is. Screen readers skip it,
 * so the same has to be said in words beside it.
 */
export function UsageBar({ usedCentavos, ofCentavos }: UsageBarProps) {
  const isOver = usedCentavos > ofCentavos;

  return (
    <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-control-hover">
      <div
        className={`h-full rounded-full ${isOver ? "bg-danger" : "bg-accent"}`}
        style={{ width: `${isOver ? 100 : (usedCentavos / ofCentavos) * 100}%` }}
      />
    </div>
  );
}
