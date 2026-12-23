import type { Account } from "../api/types";
import { Balance } from "../components/Balance";
import { Button } from "../components/Button";
import { LineIcon } from "../components/LineIcon";
import { ACCOUNT_TYPES } from "./describe-account";

/** More would push the entries added last too far down. */
const CARD_COUNT = 4;

interface AccountCardsProps {
  accounts: Account[];
  /** Opens the page with all accounts. */
  onSeeMore: () => void;
}

/**
 * The balances of the accounts that were added first, only to look at. They fill their space without a gap,
 * in at most two rows.
 */
export function AccountCards({ accounts, onSeeMore }: AccountCardsProps) {
  const shown = accounts.slice(0, CARD_COUNT);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <ul aria-label="Accounts" className="grid grow auto-rows-fr grid-cols-2 gap-4">
        {shown.map((account, index) => (
          <AccountCard
            key={account.id}
            account={account}
            isFullWidth={shown.length <= 2 || (shown.length === 3 && index === 2)}
          />
        ))}
      </ul>
      {accounts.length > CARD_COUNT && (
        <div className="-mb-1 flex justify-end">
          <Button variant="quiet" onClick={onSeeMore}>
            See more
          </Button>
        </div>
      )}
    </div>
  );
}

interface AccountCardProps {
  account: Account;
  /** Whether it has a row of its own. */
  isFullWidth: boolean;
}

function AccountCard({ account, isFullWidth }: AccountCardProps) {
  const { label, icon } = ACCOUNT_TYPES[account.accountType];
  return (
    <li
      className={`flex min-w-0 flex-col rounded-panel p-4 glass ${isFullWidth ? "col-span-2" : ""}`}
    >
      <p className="truncate font-medium">{account.name}</p>
      <p className="flex items-center gap-1.5 text-sm text-faded">
        <LineIcon path={icon} className="size-3.5" />
        {label}
      </p>
      <Balance centavos={account.balanceCentavos} className="mt-1 text-lg font-semibold" />
    </li>
  );
}
