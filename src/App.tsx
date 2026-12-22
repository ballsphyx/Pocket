import { useState } from "react";
import { flushSync } from "react-dom";
import { createEntry, deleteEntry, updateEntry } from "./api/commands";
import type { CommandError, Entry, EntryInput } from "./api/types";
import { Button } from "./components/Button";
import { PocketMark } from "./components/PocketMark";
import { ErrorMessage, type Message, StatusMessage } from "./components/StatusMessage";
import { BalanceCard } from "./entries/BalanceCard";
import { DeleteEntryDialog } from "./entries/DeleteEntryDialog";
import { describeEntry } from "./entries/describe-entry";
import { EditEntryDialog } from "./entries/EditEntryDialog";
import { EntryForm } from "./entries/EntryForm";
import { EntryList } from "./entries/EntryList";
import { useOverview } from "./entries/use-overview";

interface OpenDialog {
  action: "edit" | "delete";
  entry: Entry;
}

export function App() {
  const { categories, state, section, tryAgain, showMore, refresh, refreshAfterChange } =
    useOverview();
  const [openDialog, setOpenDialog] = useState<OpenDialog | null>(null);
  const [confirmation, setConfirmation] = useState<Message | null>(null);

  function confirm(text: string) {
    setConfirmation((previous) => ({ id: (previous?.id ?? 0) + 1, text }));
  }

  async function saveNewEntry(input: EntryInput): Promise<CommandError | null> {
    const result = await createEntry(input);
    if (!result.ok) {
      return result.error;
    }
    confirm(`${describeEntry(result.value)} saved.`);
    void refreshAfterChange();
    return null;
  }

  async function saveEdit(entry: Entry, input: EntryInput): Promise<CommandError | null> {
    const result = await updateEntry(entry.id, input);
    if (!result.ok) {
      return handleFailedChange(result.error);
    }
    await finishChange(`${describeEntry(result.value)} updated.`);
    return null;
  }

  async function confirmDeletion(entry: Entry): Promise<CommandError | null> {
    const result = await deleteEntry(entry.id);
    if (!result.ok) {
      return handleFailedChange(result.error);
    }
    await finishChange(`${describeEntry(entry)} deleted.`);
    return null;
  }

  function handleFailedChange(error: CommandError): CommandError {
    if (error.kind === "notFound") {
      // The list still shows an entry that is gone
      void refresh();
    }
    return error;
  }

  /** Closes the dialog once the list is up to date, so that focus returns to what is still there. */
  async function finishChange(confirmationText: string) {
    await refreshAfterChange();
    flushSync(() => setOpenDialog(null));
    confirm(confirmationText);
  }

  return (
    <div className="flex h-dvh flex-col">
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 md:p-8">
          <header className="flex items-center gap-2">
            <PocketMark />
            <h1 className="text-lg font-semibold tracking-tight">Pocket</h1>
          </header>
          <div className={`flex flex-col gap-4 ${categories ? "md:layout-columns" : ""}`}>
            {state.status === "ready" && (
              <BalanceCard balanceCentavos={state.overview.balanceCentavos} />
            )}
            {categories && (
              <section
                aria-labelledby="new-entry-heading"
                className="rounded-panel p-4 glass md:col-start-1 md:row-span-2 md:row-start-1 md:p-5"
              >
                <h2 id="new-entry-heading" className="mb-4 text-lg font-semibold">
                  New entry
                </h2>
                <EntryForm categories={categories} onSave={saveNewEntry} />
              </section>
            )}
            <section
              ref={section}
              aria-label="Entries"
              tabIndex={-1}
              className="min-w-0 rounded-panel p-4 glass md:col-start-2 md:p-6"
            >
              <h2 className="text-lg font-semibold">Entries</h2>
              {state.status === "loading" && (
                <p className="py-4 text-faded">Loading your entries…</p>
              )}
              {state.status === "failed" && (
                <div className="flex flex-col items-start gap-4 py-4">
                  <ErrorMessage>{state.message}</ErrorMessage>
                  <Button onClick={tryAgain}>Try again</Button>
                </div>
              )}
              {state.status === "ready" && categories && (
                <EntryList
                  entries={state.overview.entries}
                  hasMore={state.overview.hasMore}
                  categories={categories}
                  onShowMore={showMore}
                  onEdit={(entry) => setOpenDialog({ action: "edit", entry })}
                  onDelete={(entry) => setOpenDialog({ action: "delete", entry })}
                />
              )}
            </section>
          </div>
        </div>
      </main>
      <StatusMessage message={confirmation} />
      {openDialog?.action === "edit" && categories && (
        <EditEntryDialog
          entry={openDialog.entry}
          categories={categories}
          onSave={(input) => saveEdit(openDialog.entry, input)}
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "delete" && categories && (
        <DeleteEntryDialog
          entry={openDialog.entry}
          categories={categories}
          onDelete={() => confirmDeletion(openDialog.entry)}
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
    </div>
  );
}
