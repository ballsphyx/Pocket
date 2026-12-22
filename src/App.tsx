import { useState } from "react";
import { flushSync } from "react-dom";
import { createEntry, deleteEntry, updateEntry } from "./api/commands";
import type { CommandError, Entry, EntryInput } from "./api/types";
import { Button } from "./components/Button";
import { ErrorMessage } from "./components/ErrorMessage";
import { Notification, type NotificationContent } from "./components/Notification";
import { PocketMark } from "./components/PocketMark";
import { DeleteEntryDialog } from "./entries/DeleteEntryDialog";
import { EntryFormDialog } from "./entries/EntryFormDialog";
import { EntryList } from "./entries/EntryList";
import { NotifiedAmount } from "./entries/NotifiedAmount";
import { useOverview } from "./entries/use-overview";

type OpenDialog = { action: "log" } | { action: "edit" | "delete"; entry: Entry };

export function App() {
  const { categories, state, section, tryAgain, showMore, refresh, refreshAfterChange } =
    useOverview();
  const [openDialog, setOpenDialog] = useState<OpenDialog | null>(null);
  const [notification, setNotification] = useState<NotificationContent | null>(null);

  function notify(title: string, entry: Entry) {
    setNotification((previous) => ({
      id: (previous?.id ?? 0) + 1,
      title,
      details: <NotifiedAmount entry={entry} />,
    }));
  }

  async function saveNewEntry(input: EntryInput): Promise<CommandError | null> {
    const result = await createEntry(input);
    if (!result.ok) {
      return result.error;
    }
    await finishChange("Successfully logged", result.value);
    return null;
  }

  async function saveEdit(entry: Entry, input: EntryInput): Promise<CommandError | null> {
    const result = await updateEntry(entry.id, input);
    if (!result.ok) {
      return handleFailedChange(result.error);
    }
    await finishChange("Successfully updated", result.value);
    return null;
  }

  async function confirmDeletion(entry: Entry): Promise<CommandError | null> {
    const result = await deleteEntry(entry.id);
    if (!result.ok) {
      return handleFailedChange(result.error);
    }
    await finishChange("Successfully deleted", entry);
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
  async function finishChange(title: string, entry: Entry) {
    await refreshAfterChange();
    flushSync(() => setOpenDialog(null));
    notify(title, entry);
  }

  return (
    <div className="flex h-dvh flex-col">
      <main className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-4 p-4 md:gap-6 md:p-8">
        <header className="flex items-center gap-2">
          <PocketMark />
          <h1 className="text-lg font-semibold tracking-tight">Pocket</h1>
        </header>
        <section
          ref={section}
          aria-label="Entries"
          tabIndex={-1}
          className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-panel glass"
        >
          <div className="flex min-h-18 items-center justify-between gap-4 border-b border-seam px-4 py-3 md:px-6">
            <h2 className="text-lg font-semibold">Entries</h2>
            {categories && (
              <Button
                variant="primary"
                accessibleName="Log entry"
                onClick={() => setOpenDialog({ action: "log" })}
              >
                Log
              </Button>
            )}
          </div>
          {/* Only the entries scroll, so that the button above them stays in reach */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 md:px-6">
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
          </div>
        </section>
      </main>
      <Notification notification={notification} />
      {openDialog?.action === "log" && categories && (
        <EntryFormDialog
          categories={categories}
          onSave={saveNewEntry}
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "edit" && categories && (
        <EntryFormDialog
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
