import type { RefObject } from "react";
import { AccountCards } from "../accounts/AccountCards";
import type { Account, Categories, Overview } from "../api/types";
import { BudgetOverview } from "../budgets/BudgetOverview";
import { Button } from "../components/Button";
import { BalanceCard } from "../entries/BalanceCard";
import { EntryList } from "../entries/EntryList";
import { OverviewSection } from "../entries/OverviewSection";
import type { OverviewState } from "../entries/use-overview";
import { LoanOverview } from "../loans/LoanOverview";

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
  /** Opens the page with all budgets. */
  onGoToBudgets: () => void;
  /** Opens the page with all entries, where they can be logged and changed. */
  onGoToEntries: () => void;
  /** Opens the page with all loans. */
  onGoToLoans: () => void;
}

/**
 * The budget and the loans below it get 70% of the width and the entries 30%. Where the page is too narrow for
 * that, the entries are below them. Together they are at least so high that each shows some of its content. Only a
 * window that is too small for that makes the page scroll.
 */
const WITH_PLANS_CLASSES =
  "min-h-248 grid-rows-[minmax(0,2fr)_minmax(0,1fr)] @columns:min-h-96 @columns:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] @columns:grid-rows-1";

/**
 * The Total Balance, the first accounts, the current budget, the next payments of loans, and the entries added
 * last. Nothing can be changed here.
 */
export function HomePage({
  categories,
  state,
  section,
  onTryAgain,
  onOpenAccount,
  onGoToAccounts,
  onGoToBudgets,
  onGoToEntries,
  onGoToLoans,
}: HomePageProps) {
  const arePlansShown = state.status === "ready" && categories !== null;
  const hasEntries = state.status === "ready" && state.overview.recentlyAdded.length > 0;

  return (
    <div className="@container flex min-h-full flex-col gap-4">
      {state.status === "ready" && (
        <Balances
          overview={state.overview}
          onOpenAccount={onOpenAccount}
          onGoToAccounts={onGoToAccounts}
        />
      )}
      {/* Its size does not depend on what is in it (contain-size), so that its parts scroll and not the page. The
          entries stay the same element when the budget and loans appear, so that they keep focus */}
      <div
        className={`grid flex-1 grid-cols-1 gap-4 contain-size ${arePlansShown ? WITH_PLANS_CLASSES : "min-h-80 grid-rows-1"}`}
      >
        {state.status === "ready" && categories && (
          <div className="grid min-h-0 min-w-0 grid-cols-1 grid-rows-[minmax(0,3fr)_minmax(0,2fr)] gap-4">
            <BudgetOverview budgets={state.overview.budgets} onGoToBudgets={onGoToBudgets} />
            <LoanOverview loans={state.overview.loans} onGoToLoans={onGoToLoans} />
          </div>
        )}
        <OverviewSection
          heading="Recently added"
          hasScrollStop
          loadingText="Loading your entries…"
          action={
            hasEntries && (
              <Button accessibleName="See all entries" onClick={onGoToEntries}>
                See all
              </Button>
            )
          }
          state={state}
          section={section}
          onTryAgain={onTryAgain}
        >
          {({ accounts, loans, recentlyAdded }) =>
            categories && (
              <EntryList
                entries={recentlyAdded}
                categories={categories}
                accounts={accounts}
                loans={loans}
                emptyMessage={
                  accounts.length === 0
                    ? "Nothing here yet."
                    : "Nothing here yet. Open Income/Expense to log your first entry."
                }
                emptyAction={<Button onClick={onGoToEntries}>Go to Income/Expense</Button>}
                areNotesShortened
              />
            )
          }
        </OverviewSection>
      </div>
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
