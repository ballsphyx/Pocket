import type { RefObject } from "react";
import type { Categories, Entry } from "../api/types";
import { Button } from "../components/Button";
import { EntriesSection } from "./EntriesSection";
import { EntryList } from "./EntryList";
import type { OverviewState } from "./use-overview";

interface IncomeExpensePageProps {
  /** Null until they are loaded. */
  categories: Categories | null;
  state: OverviewState;
  section: RefObject<HTMLElement | null>;
  onTryAgain: () => void;
  onShowMore: () => void;
  onLog: () => void;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
}

/** Every entry, newest first, with everything that can be done with them. */
export function IncomeExpensePage({
  categories,
  state,
  section,
  onTryAgain,
  onShowMore,
  onLog,
  onEdit,
  onDelete,
}: IncomeExpensePageProps) {
  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col">
      <EntriesSection
        heading="Entries"
        action={
          categories && (
            <Button variant="primary" accessibleName="Log entry" onClick={onLog}>
              Log
            </Button>
          )
        }
        state={state}
        section={section}
        onTryAgain={onTryAgain}
      >
        {({ entries, hasMore }) =>
          categories && (
            <EntryList
              entries={entries}
              categories={categories}
              emptyMessage="Nothing here yet. Use the Log button to log your first entry."
              hasMore={hasMore}
              onShowMore={onShowMore}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          )
        }
      </EntriesSection>
    </div>
  );
}
