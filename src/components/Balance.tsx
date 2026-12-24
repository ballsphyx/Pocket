import { formatPesos } from "../format/peso";

interface BalanceProps {
  centavos: number;
  /** Its size and weight. */
  className: string;
}

/**
 * A balance, which is red when it is negative. It wraps when it is too long, and is never shortened. A line
 * is filled before the next one starts, so that the minus sign is never on a line of its own. It can also be
 * part of a button.
 */
export function Balance({ centavos, className }: BalanceProps) {
  return (
    <span
      className={`block break-all tabular-nums ${className} ${centavos < 0 ? "text-danger" : ""}`}
    >
      {formatPesos(centavos)}
    </span>
  );
}
