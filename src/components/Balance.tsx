import { formatPesos } from "../format/peso";

interface BalanceProps {
  centavos: number;
  /** Its size and weight. */
  className: string;
}

/**
 * A balance, which is red when it is negative. It wraps when it is too long, and is never shortened. A line
 * is filled before the next one starts, so that the minus sign is never on a line of its own.
 */
export function Balance({ centavos, className }: BalanceProps) {
  return (
    <p
      className={`break-all tabular-nums ${className} ${centavos < 0 ? "text-danger" : ""}`}
    >
      {formatPesos(centavos)}
    </p>
  );
}
