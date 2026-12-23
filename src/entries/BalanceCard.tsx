import { Balance } from "../components/Balance";

export function BalanceCard({ balanceCentavos }: { balanceCentavos: number }) {
  return (
    <section
      aria-label="Total Balance"
      className="min-w-0 rounded-panel p-5 glass md:p-6"
    >
      <p className="text-faded">Total Balance</p>
      <Balance centavos={balanceCentavos} className="text-total font-semibold tracking-tight" />
    </section>
  );
}
