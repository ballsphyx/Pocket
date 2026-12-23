import { useCallback, useId, useRef, useState } from "react";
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
import { NavigationBar } from "./navigation/NavigationBar";
import { PAGE_NAMES, type Page } from "./navigation/pages";
import { type NavigationBarForm, useNavigationBar } from "./navigation/use-navigation-bar";

type OpenDialog = { action: "log" } | { action: "edit" | "delete"; entry: Entry };

/**
 * The page makes room for the bar by sliding, and leaves the same space free at its other side. While it
 * moves it keeps the larger of its two widths, so that toggling the bar again and again stays smooth.
 */
const PAGE_CLASSES: Record<NavigationBarForm, string> = {
  full: "mr-56 translate-x-56 sliding-before-shrinking",
  strip: "mr-16 translate-x-16 sliding",
  overPage: "",
  hidden: "",
};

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

  // These stay the same, so that the rows of the list are not drawn again when the bar moves
  const askToEdit = useCallback((entry: Entry) => setOpenDialog({ action: "edit", entry }), []);
  const askToDelete = useCallback((entry: Entry) => setOpenDialog({ action: "delete", entry }), []);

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
    <>
      {/* In a narrow window, the space at the top is for the Pocket name and the bar's button */}
      <div className="relative isolate h-dvh overflow-x-clip pt-17 md:pt-0">
        {isBarOverPage && <div className="absolute inset-0 z-10 bg-backdrop" />}
        <NavigationBar
          ref={navigationBar.bar}
          button={navigationBar.button}
          form={navigationBar.form}
          page={page}
          onToggle={navigationBar.toggle}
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
          className={`h-full overflow-y-auto p-4 -outline-offset-2 ${PAGE_CLASSES[navigationBar.form]}`}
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
              onEdit={askToEdit}
              onDelete={askToDelete}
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
    </>
  );
}
