import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createEntry, deleteEntry, updateEntry } from "./api/commands";
import type { CommandError, Entry, EntryInput } from "./api/types";
import { Notification, type NotificationContent } from "./components/Notification";
import { DeleteEntryDialog } from "./entries/DeleteEntryDialog";
import { EntryFormDialog } from "./entries/EntryFormDialog";
import { IncomeExpensePage } from "./entries/IncomeExpensePage";
import { NotifiedAmount } from "./entries/NotifiedAmount";
import { useOverview } from "./entries/use-overview";
import { HomePage } from "./home/HomePage";
import { AppHeader } from "./navigation/AppHeader";
import { NavigationBar } from "./navigation/NavigationBar";
import { PAGE_NAMES, type Page } from "./navigation/pages";
import { useNavigationBar } from "./navigation/use-navigation-bar";

type OpenDialog = { action: "log" } | { action: "edit" | "delete"; entry: Entry };

export function App() {
  const { categories, state, section, tryAgain, showMore, refresh, refreshAfterChange } =
    useOverview();
  const [page, setPage] = useState<Page>("home");
  const [openDialog, setOpenDialog] = useState<OpenDialog | null>(null);
  const [notification, setNotification] = useState<NotificationContent | null>(null);

  const navigationBar = useNavigationBar();
  const isBarOverPage = navigationBar.form === "overPage";
  const headingId = useId();
  const pageArea = useRef<HTMLElement>(null);

  function choosePage(chosen: Page) {
    if (chosen === page) {
      navigationBar.closeAndKeepFocus();
      return;
    }
    // Focus can only move to the new page once it is on screen and in reach
    flushSync(() => {
      setPage(chosen);
      navigationBar.close();
    });
    pageArea.current?.focus({ preventScroll: true });
  }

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
      <AppHeader
        page={page}
        isBarExpanded={navigationBar.isExpanded}
        onToggleBar={navigationBar.toggle}
        onChoosePage={choosePage}
        barButton={navigationBar.button}
      />
      {/* Notifications appear at the top of this area, so they never cover the header */}
      <div className="relative isolate flex min-h-0 flex-1">
        {isBarOverPage && <div className="absolute inset-0 z-10 bg-backdrop" />}
        <NavigationBar
          ref={navigationBar.bar}
          form={navigationBar.form}
          page={page}
          onChoosePage={choosePage}
        />
        {/* A new element for each page starts at the top. The home page has no controls of its own, so
            it has to be reachable with Tab for the arrow keys to scroll it */}
        <main
          key={page}
          ref={pageArea}
          aria-labelledby={headingId}
          inert={isBarOverPage}
          tabIndex={page === "home" ? 0 : -1}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 -outline-offset-2 md:p-8"
        >
          <h1 id={headingId} className="sr-only">
            {PAGE_NAMES[page]}
          </h1>
          {page === "home" ? (
            <HomePage
              categories={categories}
              state={state}
              section={section}
              onTryAgain={tryAgain}
            />
          ) : (
            <IncomeExpensePage
              categories={categories}
              state={state}
              section={section}
              onTryAgain={tryAgain}
              onShowMore={showMore}
              onLog={() => setOpenDialog({ action: "log" })}
              onEdit={(entry) => setOpenDialog({ action: "edit", entry })}
              onDelete={(entry) => setOpenDialog({ action: "delete", entry })}
            />
          )}
        </main>
        <Notification notification={notification} />
      </div>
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
