import type { RefObject } from "react";
import type { Categories, DeletableEntry, EditableEntry } from "../api/types";
import { Button } from "../components/Button";
import { EntryList } from "./EntryList";
import { OverviewSection } from "./OverviewSection";
import type { OverviewState } from "./use-overview";

interface IncomeExpensePageProps {
  /** Null until they are loaded. */
  categories: Categories | null;
  state: OverviewState;
  section: RefObject<HTMLElement | null>;
  onTryAgain: () => void;
  onShowMore: () => void;
  onLog: () => void;
  /** Opens the page where accounts can be added. */
  onGoToAccounts: () => void;
  onEdit: (entry: EditableEntry) => void;
  onDelete: (entry: DeletableEntry) => void;
}

/** Every entry, newest first, with everything that can be done with them. */
export function IncomeExpensePage({
  categories,
  state,
  section,
  onTryAgain,
  onShowMore,
  onLog,
  onGoToAccounts,
  onEdit,
  onDelete,
}: IncomeExpensePageProps) {
  return (
    <div className="flex h-full flex-col">
      <OverviewSection
        heading="Entries"
        loadingText="Loading your entries…"
        action={
          // Until the accounts are known, it is also not known which of the two is needed
          categories &&
          state.status === "ready" &&
          (state.overview.accounts.length === 0 ? (
            <Button variant="primary" onClick={onGoToAccounts}>
              Go to Accounts
            </Button>
          ) : (
            <Button variant="primary" accessibleName="Log entry" onClick={onLog}>
              Log
            </Button>
          ))
        }
        state={state}
        section={section}
        onTryAgain={onTryAgain}
      >
        {({ accounts, loans, entries, hasMore }) =>
          categories && (
            <EntryList
              entries={entries}
              categories={categories}
              accounts={accounts}
              loans={loans}
              emptyMessage={
                accounts.length === 0
                  ? "You need an account before you can log an entry."
                  : "Nothing here yet. Use the Log button to log your first entry."
              }
              hasMore={hasMore}
              onShowMore={onShowMore}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          )
        }
      </OverviewSection>
    </div>
  );
}
