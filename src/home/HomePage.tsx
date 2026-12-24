import type { RefObject } from "react";
import { AccountCards } from "../accounts/AccountCards";
import type { Account, Categories, Overview } from "../api/types";
import { Button } from "../components/Button";
import { BalanceCard } from "../entries/BalanceCard";
import { EntryList } from "../entries/EntryList";
import { OverviewSection } from "../entries/OverviewSection";
import type { OverviewState } from "../entries/use-overview";

interface HomePageProps {
  /** Null until they are loaded. */
  categories: Categories | null;
  state: OverviewState;
  section: RefObject<HTMLElement | null>;
  onTryAgain: () => void;
  /** Opens the page with all accounts at this one. */
  onOpenAccount: (account: Account) => void;
  /** Opens the page with all accounts, where new ones can be added. */
  onGoToAccounts: () => void;
}

/** The Total Balance, the first accounts, and the entries added last. Nothing can be changed here. */
export function HomePage({
  categories,
  state,
  section,
  onTryAgain,
  onOpenAccount,
  onGoToAccounts,
}: HomePageProps) {
  return (
    <div className="@container flex min-h-full flex-col gap-4">
      {state.status === "ready" && (
        <Balances
          overview={state.overview}
          onOpenAccount={onOpenAccount}
          onGoToAccounts={onGoToAccounts}
        />
      )}
      <OverviewSection
        heading="Recently added"
        loadingText="Loading your entries…"
        state={state}
        section={section}
        onTryAgain={onTryAgain}
      >
        {({ accounts, recentlyAdded }) =>
          categories && (
            <EntryList
              entries={recentlyAdded}
              categories={categories}
              accounts={accounts}
              emptyMessage={
                accounts.length === 0
                  ? "Nothing here yet."
                  : "Nothing here yet. Open Income/Expense to log your first entry."
              }
              areNotesShortened
            />
          )
        }
      </OverviewSection>
    </div>
  );
}

interface BalancesProps {
  overview: Overview;
  onOpenAccount: (account: Account) => void;
  onGoToAccounts: () => void;
}

/** The accounts are beside the Total Balance where the page is wide enough, and otherwise below it. */
function Balances({
  overview: { accounts, balanceCentavos },
  onOpenAccount,
  onGoToAccounts,
}: BalancesProps) {
  return (
    <div className="grid gap-4 @2xl:grid-cols-2">
      <BalanceCard balanceCentavos={balanceCentavos} />
      {accounts.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-panel p-5 glass md:p-6">
          <p className="text-faded">
            You have no accounts yet. Add one on the Accounts page to start logging.
          </p>
          <Button variant="primary" onClick={onGoToAccounts}>
            Go to Accounts
          </Button>
        </div>
      ) : (
        <AccountCards
          accounts={accounts}
          onOpenAccount={onOpenAccount}
          onSeeMore={onGoToAccounts}
        />
      )}
    </div>
  );
}
