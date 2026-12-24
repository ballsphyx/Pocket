import { type ReactNode, useCallback, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AccountFormDialog } from "./accounts/AccountFormDialog";
import { AccountsPage } from "./accounts/AccountsPage";
import { DeleteAccountDialog } from "./accounts/DeleteAccountDialog";
import {
  createAccount,
  createEntry,
  deleteAccount,
  deleteEntry,
  updateAccount,
  updateEntry,
} from "./api/commands";
import type {
  Account,
  CommandError,
  CommandResult,
  EditableEntry,
  Entry,
  Field,
} from "./api/types";
import { Notification, type NotificationContent } from "./components/Notification";
import { DeleteEntryDialog } from "./entries/DeleteEntryDialog";
import { EntryFormDialog } from "./entries/EntryFormDialog";
import { IncomeExpensePage } from "./entries/IncomeExpensePage";
import { NotifiedAmount } from "./entries/NotifiedAmount";
import { useOverview } from "./entries/use-overview";
import { formatPesos } from "./format/peso";
import { HomePage } from "./home/HomePage";
import { NavigationBar } from "./navigation/NavigationBar";
import { PAGE_NAMES, type Page } from "./navigation/pages";
import { type NavigationBarForm, useNavigationBar } from "./navigation/use-navigation-bar";

type OpenDialog =
  | { action: "addAccount" }
  | { action: "editAccount" | "deleteAccount"; account: Account }
  | { action: "log" }
  | { action: "edit"; entry: EditableEntry }
  | { action: "delete"; entry: Entry };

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

/** Whether the page may still show something that is gone, or not yet show what is new. */
function isAboutOutdatedPage(error: CommandError): boolean {
  const outdatedFields: Field[] = ["account", "toAccount", "balance", "name"];
  return (
    error.kind === "notFound" ||
    error.kind === "inUse" ||
    (error.kind === "validation" && error.fields.some(({ field }) => outdatedFields.includes(field)))
  );
}

export function App() {
  const { categories, accounts, state, section, tryAgain, showMore, refresh, refreshAfterChange } =
    useOverview();
  const [page, setPage] = useState<Page>("home");
  /** The account whose card opened the Accounts page. */
  const [startAccountId, setStartAccountId] = useState<number | null>(null);
  const [openDialog, setOpenDialog] = useState<OpenDialog | null>(null);
  const [notification, setNotification] = useState<NotificationContent | null>(null);

  const navigationBar = useNavigationBar();
  const isBarOverPage = navigationBar.form === "overPage";
  const headingId = useId();
  const pageArea = useRef<HTMLElement>(null);
  const startRow = useRef<HTMLLIElement>(null);

  // These stay the same, so that the rows of the list are not drawn again when the bar moves
  const askToEdit = useCallback(
    (entry: EditableEntry) => setOpenDialog({ action: "edit", entry }),
    [],
  );
  const askToDelete = useCallback((entry: Entry) => setOpenDialog({ action: "delete", entry }), []);

  function choosePage(chosen: Page) {
    if (chosen === page) {
      navigationBar.closeAndKeepFocus();
      return;
    }
    // Focus can only move to the new page once it is on screen and in reach
    flushSync(() => {
      setPage(chosen);
      setStartAccountId(null);
      navigationBar.close();
    });
    pageArea.current?.focus({ preventScroll: true });
  }

  /** Opens the Accounts page with focus on one account, or on the page if that is gone. */
  function openAccount({ id }: Account) {
    choosePage("accounts");
    flushSync(() => setStartAccountId(id));
    startRow.current?.focus();
  }

  function notify(title: string, details: ReactNode) {
    setNotification((previous) => ({ id: (previous?.id ?? 0) + 1, title, details }));
  }

  /**
   * Shows and confirms a change, or returns why it failed. The dialog closes once the page is up to date,
   * so that focus returns to what is still there.
   */
  async function finishChange<Value>(
    result: CommandResult<Value>,
    title: string,
    describe: (value: Value) => ReactNode,
  ): Promise<CommandError | null> {
    if (!result.ok) {
      if (isAboutOutdatedPage(result.error)) {
        void refresh();
      }
      return result.error;
    }
    await refreshAfterChange();
    flushSync(() => setOpenDialog(null));
    notify(title, describe(result.value));
    return null;
  }

  const describeChangedEntry = (entry: Entry) => <NotifiedAmount entry={entry} accounts={accounts} />;
  const describeChangedAccount = ({ name }: Account) => (
    <span className="font-semibold">{name}</span>
  );
  /** Also shows the balance when it is another one than the form opened with. */
  const describeEditedAccount = (saved: Account, shown: Account) => (
    <>
      {describeChangedAccount(saved)}{" "}
      {saved.balanceCentavos !== shown.balanceCentavos && (
        <span className="font-semibold tabular-nums">{formatPesos(saved.balanceCentavos)}</span>
      )}
    </>
  );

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
        {/* A new element for each page starts at the top. The home page may have no controls of its own,
            so it has to be reachable with Tab for the arrow keys to scroll it */}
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
          {page === "home" && (
            <HomePage
              categories={categories}
              state={state}
              section={section}
              onTryAgain={tryAgain}
              onOpenAccount={openAccount}
              onGoToAccounts={() => choosePage("accounts")}
            />
          )}
          {page === "incomeExpense" && (
            <IncomeExpensePage
              categories={categories}
              state={state}
              section={section}
              onTryAgain={tryAgain}
              onShowMore={showMore}
              onLog={() => setOpenDialog({ action: "log" })}
              onGoToAccounts={() => choosePage("accounts")}
              onEdit={askToEdit}
              onDelete={askToDelete}
            />
          )}
          {page === "accounts" && (
            <AccountsPage
              state={state}
              section={section}
              startAccountId={startAccountId}
              startRow={startRow}
              onTryAgain={tryAgain}
              onAdd={() => setOpenDialog({ action: "addAccount" })}
              onEdit={(account) => setOpenDialog({ action: "editAccount", account })}
              onDelete={(account) => setOpenDialog({ action: "deleteAccount", account })}
            />
          )}
        </main>
        <Notification notification={notification} />
      </div>
      {openDialog?.action === "addAccount" && (
        <AccountFormDialog
          onSave={async (input) =>
            finishChange(await createAccount(input), "Successfully added", describeChangedAccount)
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "editAccount" && (
        <AccountFormDialog
          account={openDialog.account}
          onSave={async (input) =>
            finishChange(
              await updateAccount(openDialog.account.id, input),
              "Successfully updated",
              (saved) => describeEditedAccount(saved, openDialog.account),
            )
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "deleteAccount" && (
        <DeleteAccountDialog
          account={openDialog.account}
          onDelete={async () =>
            finishChange(await deleteAccount(openDialog.account.id), "Successfully deleted", () =>
              describeChangedAccount(openDialog.account),
            )
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "log" && categories && (
        <EntryFormDialog
          categories={categories}
          accounts={accounts}
          onSave={async (input) =>
            finishChange(await createEntry(input), "Successfully logged", describeChangedEntry)
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "edit" && categories && (
        <EntryFormDialog
          entry={openDialog.entry}
          categories={categories}
          accounts={accounts}
          onSave={async (input) =>
            finishChange(
              await updateEntry(openDialog.entry.id, input),
              "Successfully updated",
              describeChangedEntry,
            )
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "delete" && categories && (
        <DeleteEntryDialog
          entry={openDialog.entry}
          categories={categories}
          accounts={accounts}
          onDelete={async () =>
            finishChange(await deleteEntry(openDialog.entry.id), "Successfully deleted", () =>
              describeChangedEntry(openDialog.entry),
            )
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
    </>
  );
}
