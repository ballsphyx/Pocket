import { type ReactNode, useCallback, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AccountFormDialog } from "./accounts/AccountFormDialog";
import { AccountsPage } from "./accounts/AccountsPage";
import { DeleteAccountDialog } from "./accounts/DeleteAccountDialog";
import {
  createAccount,
  createBudget,
  createEntry,
  createLoan,
  createPayment,
  deleteAccount,
  deleteBudget,
  deleteEntry,
  deleteLoan,
  deletePayment,
  renameLoan,
  updateAccount,
  updateBudget,
  updateEntry,
  updateLoan,
} from "./api/commands";
import type {
  Account,
  Budget,
  BudgetInput,
  CommandError,
  CommandResult,
  DeletableEntry,
  EditableEntry,
  Field,
  Loan,
  LoanEntry,
  Look,
  Overview,
} from "./api/types";
import { BudgetFormDialog } from "./budgets/BudgetFormDialog";
import { BudgetPage } from "./budgets/BudgetPage";
import { DeleteBudgetDialog } from "./budgets/DeleteBudgetDialog";
import { Notification, type NotificationContent } from "./components/Notification";
import { DeleteEntryDialog } from "./entries/DeleteEntryDialog";
import { EntryFormDialog } from "./entries/EntryFormDialog";
import { IncomeExpensePage } from "./entries/IncomeExpensePage";
import { NotifiedAmount } from "./entries/NotifiedAmount";
import { useOverview } from "./entries/use-overview";
import { formatToday } from "./format/date-time";
import { formatPesos } from "./format/peso";
import { HomePage } from "./home/HomePage";
import { DeleteLoanDialog } from "./loans/DeleteLoanDialog";
import { DeletePaymentDialog } from "./loans/DeletePaymentDialog";
import { LoanFormDialog } from "./loans/LoanFormDialog";
import { LoansPage } from "./loans/LoansPage";
import { PaymentFormDialog } from "./loans/PaymentFormDialog";
import { NavigationBar } from "./navigation/NavigationBar";
import { PAGE_NAMES, type Page } from "./navigation/pages";
import { type NavigationBarForm, useNavigationBar } from "./navigation/use-navigation-bar";
import { FIRST_LOOK, useLook } from "./theme/use-look";

type OpenDialog =
  | { action: "addAccount" }
  | { action: "editAccount" | "deleteAccount"; account: Account }
  | { action: "log" }
  | { action: "edit"; entry: EditableEntry }
  | { action: "delete"; entry: DeletableEntry }
  /** `overview` is that of the day on which the form was opened. A copy starts with the values of `original`. */
  | { action: "addBudget"; overview: Overview; original?: Budget }
  | { action: "editBudget"; overview: Overview; budget: Budget; addsDueLoans: boolean }
  | { action: "deleteBudget"; budget: Budget }
  /** `openedOn` is the day on which the form was opened. */
  | { action: "addLoan"; openedOn: string }
  | { action: "editLoan" | "payLoan"; loan: Loan; openedOn: string }
  | { action: "deleteLoan"; loan: Loan }
  | { action: "deletePayment"; loan: Loan; payment: LoanEntry };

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

interface AppProps {
  /** The one to start with. */
  startLook?: Look;
}

export function App({ startLook = FIRST_LOOK }: AppProps) {
  const {
    categories,
    accounts,
    state,
    section,
    tryAgain,
    showMore,
    refresh,
    readForToday,
    refreshAfterChange,
    openLoan,
    closeLoan,
  } = useOverview();
  const [page, setPage] = useState<Page>("home");
  /** The account whose card opened the Accounts page. */
  const [startAccountId, setStartAccountId] = useState<number | null>(null);
  /** The budgets added since the page was opened. */
  const [addedBudgetIds, setAddedBudgetIds] = useState<number[]>([]);
  const [openDialog, setOpenDialog] = useState<OpenDialog | null>(null);
  const [notification, setNotification] = useState<NotificationContent | null>(null);

  const { look, unsavedParts, switchMode, switchTheme } = useLook(startLook);
  const navigationBar = useNavigationBar();
  const isBarOverPage = navigationBar.form === "overPage";
  const headingId = useId();
  const pageArea = useRef<HTMLElement>(null);
  const startRow = useRef<HTMLLIElement>(null);
  const loanHistory = useRef<HTMLDivElement>(null);
  /** Where focus goes after a payment was deleted: to the history, or to the list once the loan is closed. */
  const [historyOrSection] = useState(() => ({
    get current() {
      return loanHistory.current ?? section.current;
    },
  }));

  // These stay the same, so that the rows of the list are not drawn again when the bar moves
  const askToEdit = useCallback(
    (entry: EditableEntry) => setOpenDialog({ action: "edit", entry }),
    [],
  );
  const askToDelete = useCallback((entry: DeletableEntry) => setOpenDialog({ action: "delete", entry }), []);

  /** Focus can only move to the new page once it is on screen and in reach, which it is after this. */
  function showPage(chosen: Page) {
    flushSync(() => {
      setPage(chosen);
      setStartAccountId(null);
      setAddedBudgetIds([]);
      navigationBar.close();
    });
  }

  /** The Loans page then shows its list. */
  function choosePage(chosen: Page) {
    closeLoan();
    if (chosen === page) {
      navigationBar.closeAndKeepFocus();
      return;
    }
    showPage(chosen);
    pageArea.current?.focus({ preventScroll: true });
    void readForToday();
  }

  /** Opens the details of a loan from any page, or the list if it is gone. */
  async function showLoan({ id }: Loan) {
    await openLoan(id);
    showPage("loans");
    section.current?.focus({ preventScroll: true });
  }

  /** Opens the Accounts page with focus on one account, or on the page if that is gone. */
  function openAccount({ id }: Account) {
    choosePage("accounts");
    flushSync(() => setStartAccountId(id));
    startRow.current?.focus();
  }

  /**
   * Not if the presets and loans of today cannot be read. The page then says why. `shown` is the budget that is
   * copied or edited, which can have other loans that are due today.
   */
  async function openBudgetForm(
    createDialog: (overview: Overview, budget: Budget | undefined) => OpenDialog,
    shown?: Budget,
  ) {
    const overview = await readForToday();
    if (overview) {
      const budget = overview.budgets.find(({ id }) => id === shown?.id);
      setOpenDialog(createDialog(overview, budget ?? shown));
    }
  }

  function openSavedBudget(shown: Budget, addsDueLoans: boolean) {
    return openBudgetForm(
      (overview, budget = shown) => ({ action: "editBudget", overview, budget, addsDueLoans }),
      shown,
    );
  }

  /** Not if what is saved cannot be read again on a new day. The page then says why. */
  async function openLoanForm() {
    if (await readForToday()) {
      setOpenDialog({ action: "addLoan", openedOn: formatToday() });
    }
  }

  /** Shows the loan as it is by now. If it is gone, or paid and nothing is left to pay, so it is on the page too. */
  async function openSavedLoan(action: "editLoan" | "payLoan", { id }: Loan) {
    const overview = await readForToday();
    const loan = overview?.loans.find((candidate) => candidate.id === id);
    if (loan && (action === "editLoan" || loan.status !== "paid")) {
      setOpenDialog({ action, loan, openedOn: formatToday() });
    }
  }

  function askToDeletePayment(payment: LoanEntry) {
    const loans = state.status === "ready" ? state.overview.loans : [];
    const loan = loans.find(({ id }) => id === payment.loanId);
    if (loan) {
      setOpenDialog({ action: "deletePayment", loan, payment });
    }
  }

  /** From a form that needs an account. It closes first, because nothing behind it can receive focus. */
  function leaveForAccounts() {
    flushSync(() => setOpenDialog(null));
    choosePage("accounts");
  }

  function notify(content: Omit<NotificationContent, "id">) {
    setNotification((previous) => ({ ...content, id: (previous?.id ?? 0) + 1 }));
  }

  /**
   * Shows and confirms a change, or returns why it failed. The dialog closes once the page is up to date,
   * so that focus returns to what is still there. `findLoan` gives the loan that the confirmation can open.
   */
  async function finishChange<Value>(
    result: CommandResult<Value>,
    title: string,
    describe: (value: Value) => ReactNode,
    findLoan?: (value: Value) => Loan,
  ): Promise<CommandError | null> {
    if (!result.ok) {
      if (isAboutOutdatedPage(result.error)) {
        void refresh();
      }
      return result.error;
    }
    await refreshAfterChange();
    flushSync(() => setOpenDialog(null));
    const loan = findLoan?.(result.value);
    notify({
      title,
      details: describe(result.value),
      action: loan && {
        name: `Open loan ${loan.name}`,
        tooltip: "Open loan",
        onPress: () => showLoan(loan),
      },
    });
    return null;
  }

  /** Saves a new budget, which then shows its categories. */
  async function saveNewBudget(input: BudgetInput) {
    const result = await createBudget(input);
    if (result.ok) {
      setAddedBudgetIds((ids) => [...ids, result.value.id]);
    }
    return finishChange(result, "Successfully added", describeNamed);
  }

  const describeChangedEntry = (entry: DeletableEntry) => <NotifiedAmount entry={entry} accounts={accounts} />;
  const describeNamed = ({ name }: Account | Budget | Loan) => (
    <span className="font-semibold">{name}</span>
  );
  /** Also shows the balance when it is another one than the form opened with. */
  const describeEditedAccount = (saved: Account, shown: Account) => (
    <>
      {describeNamed(saved)}{" "}
      {saved.balanceCentavos !== shown.balanceCentavos && (
        <span className="font-semibold tabular-nums">{formatPesos(saved.balanceCentavos)}</span>
      )}
    </>
  );

  return (
    <>
      {/* In a narrow window, the space at the top is for the Pocket name and the bar's button */}
      <div className="relative isolate h-dvh overflow-x-clip pt-17 md:pt-0">
        <NavigationBar
          ref={navigationBar.bar}
          button={navigationBar.button}
          form={navigationBar.form}
          page={page}
          onToggle={navigationBar.toggle}
          onChoosePage={choosePage}
          look={look}
          unsavedParts={unsavedParts}
          onSwitchMode={switchMode}
          onSwitchTheme={switchTheme}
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
              onGoToBudgets={() => choosePage("budget")}
              onGoToEntries={() => choosePage("incomeExpense")}
              onGoToLoans={() => choosePage("loans")}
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
          {page === "budget" && (
            <BudgetPage
              categories={categories}
              state={state}
              section={section}
              addedIds={addedBudgetIds}
              onTryAgain={tryAgain}
              onAdd={() => openBudgetForm((overview) => ({ action: "addBudget", overview }))}
              onEdit={(budget) => openSavedBudget(budget, false)}
              onAddDueLoans={(budget) => openSavedBudget(budget, true)}
              onCopy={(shown) =>
                openBudgetForm(
                  (overview, original) => ({ action: "addBudget", overview, original }),
                  shown,
                )
              }
              onDelete={(budget) => setOpenDialog({ action: "deleteBudget", budget })}
            />
          )}
          {page === "loans" && (
            <LoansPage
              state={state}
              section={section}
              onTryAgain={tryAgain}
              onAdd={openLoanForm}
              onOpen={showLoan}
              onClose={closeLoan}
              onPay={(loan) => openSavedLoan("payLoan", loan)}
              onEdit={(loan) => openSavedLoan("editLoan", loan)}
              onDelete={(loan) => setOpenDialog({ action: "deleteLoan", loan })}
              onDeletePayment={askToDeletePayment}
              historySection={loanHistory}
            />
          )}
        </main>
        <Notification notification={notification} fallbackFocus={pageArea} />
      </div>
      {openDialog?.action === "addAccount" && (
        <AccountFormDialog
          onSave={async (input) =>
            finishChange(await createAccount(input), "Successfully added", describeNamed)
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
              describeNamed(openDialog.account),
            )
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "addBudget" && categories && (
        <BudgetFormDialog
          budget={openDialog.original}
          isCopy={openDialog.original !== undefined}
          categories={categories}
          presets={openDialog.overview.budgetPresets}
          loans={openDialog.overview.loans}
          onSave={saveNewBudget}
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "editBudget" && categories && (
        <BudgetFormDialog
          budget={openDialog.budget}
          addsDueLoans={openDialog.addsDueLoans}
          categories={categories}
          presets={openDialog.overview.budgetPresets}
          loans={openDialog.overview.loans}
          onSave={async (input) =>
            finishChange(
              await updateBudget(openDialog.budget.id, input),
              "Successfully updated",
              describeNamed,
            )
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "deleteBudget" && (
        <DeleteBudgetDialog
          budget={openDialog.budget}
          onDelete={async () =>
            finishChange(await deleteBudget(openDialog.budget.id), "Successfully deleted", () =>
              describeNamed(openDialog.budget),
            )
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "addLoan" && (
        <LoanFormDialog
          accounts={accounts}
          openedOn={openDialog.openedOn}
          onSave={async (input) =>
            finishChange(await createLoan(input), "Successfully added", describeNamed, (loan) => loan)
          }
          onGoToAccounts={leaveForAccounts}
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "editLoan" && (
        <LoanFormDialog
          loan={openDialog.loan}
          accounts={accounts}
          openedOn={openDialog.openedOn}
          onSave={async (input) => {
            const { id, hasPayments } = openDialog.loan;
            return finishChange(
              await (hasPayments ? renameLoan(id, input.name) : updateLoan(id, input)),
              "Successfully updated",
              describeNamed,
              (loan) => loan,
            );
          }}
          onGoToAccounts={leaveForAccounts}
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "deleteLoan" && (
        <DeleteLoanDialog
          loan={openDialog.loan}
          accounts={accounts}
          onDelete={async () =>
            finishChange(await deleteLoan(openDialog.loan.id), "Successfully deleted", () =>
              describeNamed(openDialog.loan),
            )
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={section}
        />
      )}
      {openDialog?.action === "deletePayment" && (
        <DeletePaymentDialog
          payment={openDialog.payment}
          loanName={openDialog.loan.name}
          accounts={accounts}
          onDelete={async () =>
            finishChange(
              await deletePayment(openDialog.payment.id),
              "Successfully deleted",
              () => describeNamed(openDialog.loan),
              () => openDialog.loan,
            )
          }
          onClose={() => setOpenDialog(null)}
          fallbackFocus={historyOrSection}
        />
      )}
      {openDialog?.action === "payLoan" && (
        <PaymentFormDialog
          loan={openDialog.loan}
          accounts={accounts}
          openedOn={openDialog.openedOn}
          onSave={async (input) =>
            finishChange(
              await createPayment(openDialog.loan.id, input),
              "Successfully recorded",
              () => describeNamed(openDialog.loan),
              () => openDialog.loan,
            )
          }
          onGoToAccounts={leaveForAccounts}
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
