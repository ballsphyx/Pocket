import { formatPesos } from "../format/peso";

export function BalanceCard({ balanceCentavos }: { balanceCentavos: number }) {
  return (
    <section
      aria-label="Total Balance"
      className="min-w-0 rounded-panel p-5 glass md:col-start-2 md:p-6"
    >
      <h2 className="text-faded">Total Balance</h2>
      <p
        className={`text-total font-semibold tracking-tight wrap-anywhere tabular-nums ${balanceCentavos < 0 ? "text-danger" : ""}`}
      >
        {formatPesos(balanceCentavos)}
      </p>
    </section>
  );
}
