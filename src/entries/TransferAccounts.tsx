interface TransferAccountsProps {
  from: string;
  to: string;
}

/** Which way the money of a transfer went. Screen readers get words instead of the arrow. */
export function TransferAccounts({ from, to }: TransferAccountsProps) {
  return (
    // The text for screen readers stays inside this, so that it never makes the page longer
    <span className="relative">
      <span aria-hidden="true">{`${from} → ${to}`}</span>
      <span className="sr-only">{`From ${from} to ${to}`}</span>
    </span>
  );
}
