import type { RefObject } from "react";
import type { Account } from "../api/types";
import { Button } from "../components/Button";
import { OverviewSection } from "../entries/OverviewSection";
import type { OverviewState } from "../entries/use-overview";
import { AccountRow } from "./AccountRow";

interface AccountsPageProps {
  state: OverviewState;
  section: RefObject<HTMLElement | null>;
  onTryAgain: () => void;
  onAdd: () => void;
  onEdit: (account: Account) => void;
  onDelete: (account: Account) => void;
}

/** Every account with its balance, in the order in which they were added. */
export function AccountsPage({
  state,
  section,
  onTryAgain,
  onAdd,
  onEdit,
  onDelete,
}: AccountsPageProps) {
  return (
    <div className="flex h-full flex-col">
      <OverviewSection
        heading="Accounts"
        loadingText="Loading your accounts…"
        action={
          <Button variant="primary" onClick={onAdd}>
            Add account
          </Button>
        }
        state={state}
        section={section}
        onTryAgain={onTryAgain}
      >
        {({ accounts }) =>
          accounts.length === 0 ? (
            <p className="py-4 text-faded">
              You have no accounts yet. Add one for your cash, each e-wallet, and each bank account.
            </p>
          ) : (
            <ul className="divide-y divide-seam">
              {accounts.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          )
        }
      </OverviewSection>
    </div>
  );
}
