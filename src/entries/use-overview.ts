import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getOverview, listCategories } from "../api/commands";
import { getErrorMessage } from "../api/error-message";
import type { Account, Categories, Overview } from "../api/types";
import { formatToday } from "../format/date-time";

const PAGE_SIZE = 100;

export type OverviewState =
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "ready"; overview: Overview };

/**
 * Loads the categories and what is saved, and loads the latter again after each change.
 *
 * Attach `section` to the element that shows the entries. When an update removes the control that
 * has focus, such as "Try again", focus moves to that element, so that keyboard users keep their
 * place.
 */
export function useOverview() {
  const [categories, setCategories] = useState<Categories | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [state, setState] = useState<OverviewState>({ status: "loading" });
  const section = useRef<HTMLElement>(null);
  const areCategoriesLoaded = useRef(false);
  const limit = useRef(PAGE_SIZE);
  const openLoanId = useRef<number | null>(null);
  const latestRequest = useRef(0);

  const showState = useCallback((newState: OverviewState) => {
    const hadFocus = section.current?.contains(document.activeElement);
    flushSync(() => {
      setState(newState);
      if (newState.status === "ready") {
        setAccounts(newState.overview.accounts);
      }
    });
    if (hadFocus && !section.current?.contains(document.activeElement)) {
      section.current?.focus({ preventScroll: true });
    }
  }, []);

  /** Returns what is then on screen, or null after a failure or when a newer request has overtaken this one. */
  const load = useCallback(
    async (failurePrefix = ""): Promise<Overview | null> => {
      latestRequest.current += 1;
      const request = latestRequest.current;

      if (!areCategoriesLoaded.current) {
        const result = await listCategories();
        if (!result.ok) {
          showState({ status: "failed", message: getErrorMessage(result.error) });
          return null;
        }
        areCategoriesLoaded.current = true;
        setCategories(result.value);
      }

      const result = await getOverview(limit.current, openLoanId.current);
      // An answer that a newer request has overtaken would show old entries
      if (request !== latestRequest.current) {
        return null;
      }
      if (!result.ok) {
        showState({ status: "failed", message: failurePrefix + getErrorMessage(result.error) });
        return null;
      }
      // The loan can have been closed since then, or be gone, and must not open again by itself
      const openLoan = openLoanId.current === null ? null : result.value.openLoan;
      openLoanId.current = openLoan?.loan.id ?? null;
      const overview = { ...result.value, openLoan };
      showState({ status: "ready", overview });
      return overview;
    },
    [showState],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return {
    categories,
    /** Those that were read last, for a dialog that is open while they are read again. */
    accounts,
    state,
    section,
    tryAgain() {
      showState({ status: "loading" });
      void load();
    },
    showMore() {
      limit.current += PAGE_SIZE;
      void load();
    },
    /** Reads the details of a loan as well, now and from then on. Without them, there is only the list. */
    openLoan(id: number) {
      openLoanId.current = id;
      return load();
    },
    closeLoan() {
      openLoanId.current = null;
      setState((current) =>
        current.status === "ready" && current.overview.openLoan
          ? { ...current, overview: { ...current.overview, openLoan: null } }
          : current,
      );
    },
    refresh: () => load(),
    /**
     * What is on screen, read again if that was on another day, because then other budgets can be current.
     * Null if there is nothing, or if it cannot be read.
     */
    async readForToday(): Promise<Overview | null> {
      if (state.status !== "ready") {
        return null;
      }
      return state.overview.today === formatToday() ? state.overview : load();
    },
    /** Shows a saved change. If that fails, says that the change itself is safe. */
    refreshAfterChange: () =>
      load("Your change was saved, but the list could not be updated. "),
  };
}
