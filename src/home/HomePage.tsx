import type { RefObject } from "react";
import type { Categories } from "../api/types";
import { BalanceCard } from "../entries/BalanceCard";
import { EntriesSection } from "../entries/EntriesSection";
import { EntryList } from "../entries/EntryList";
import type { OverviewState } from "../entries/use-overview";

interface HomePageProps {
  /** Null until they are loaded. */
  categories: Categories | null;
  state: OverviewState;
  section: RefObject<HTMLElement | null>;
  onTryAgain: () => void;
}

/** The Total Balance and the entries added last, only to look at. */
export function HomePage({ categories, state, section, onTryAgain }: HomePageProps) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 md:gap-6">
      {state.status === "ready" && (
        <BalanceCard balanceCentavos={state.overview.balanceCentavos} />
      )}
      <EntriesSection
        heading="Recently added"
        state={state}
        section={section}
        onTryAgain={onTryAgain}
      >
        {({ recentlyAdded }) =>
          categories && (
            <EntryList
              entries={recentlyAdded}
              categories={categories}
              emptyMessage="Nothing here yet. Open Income/Expense to log your first entry."
              areNotesShortened
            />
          )
        }
      </EntriesSection>
    </div>
  );
}
