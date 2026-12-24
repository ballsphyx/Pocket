import { act, createEvent, fireEvent, screen } from "@testing-library/react";
import type { Account, BalanceAdjustment, Budget, Overview } from "./api/types";

/** Examples for tests that need accounts. */
export const WALLET: Account = {
  id: 1,
  name: "Wallet",
  accountType: "cash",
  balanceCentavos: 20_000,
  inUseMessage: null,
  emptyMessage: null,
};
export const GCASH: Account = {
  id: 2,
  name: "GCash",
  accountType: "eWallet",
  balanceCentavos: 90_000,
  inUseMessage: null,
  emptyMessage: null,
};

/** "Wallet" was changed to have ₱150.00 less. */
export const ADJUSTMENT: BalanceAdjustment = {
  id: 10,
  entryType: "adjustment",
  amountCentavos: -15_000,
  category: null,
  accountId: WALLET.id,
  toAccountId: null,
  note: null,
  occurredAt: "2026-12-23T18:30",
};

/**
 * A current budget. Food is not fully spent, Transport is overspent, and a part of what is spent was not
 * planned.
 */
export const DECEMBER: Budget = {
  id: 1,
  name: "December",
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  dayCount: 31,
  status: "current",
  daysLeft: 8,
  expectedIncomeCentavos: 2_000_000,
  plannedCentavos: 800_000,
  receivedCentavos: 1_500_000,
  spentCentavos: 720_000,
  notPlannedCentavos: 50_000,
  remainingCentavos: 1_280_000,
  plannedExpenses: [
    {
      category: "food",
      plannedCentavos: 600_000,
      spentCentavos: 450_000,
      leftCentavos: 150_000,
    },
    {
      category: "transport",
      plannedCentavos: 200_000,
      spentCentavos: 220_000,
      leftCentavos: -20_000,
    },
  ],
  mostUsedCategories: ["transport", "food"],
  nextRange: { startDate: "2027-01-01", endDate: "2027-01-31" },
};

/** What Rust answers on December 24, 2026 when nothing was ever saved. */
export const EMPTY_OVERVIEW: Overview = {
  accounts: [],
  entries: [],
  hasMore: false,
  recentlyAdded: [],
  balanceCentavos: 0,
  today: "2026-12-24",
  budgets: [],
  budgetPresets: [
    { key: "week", startDate: "2026-12-24", endDate: "2026-12-30" },
    { key: "halfMonth", startDate: "2026-12-24", endDate: "2027-01-07" },
    { key: "month", startDate: "2026-12-24", endDate: "2027-01-23" },
    { key: "year", startDate: "2026-12-24", endDate: "2027-12-23" },
  ],
};

/** The same account without any money, or with less than none. */
export function makeEmpty(account: Account, balanceCentavos = 0): Account {
  return {
    ...account,
    balanceCentavos,
    emptyMessage: "This account is empty. Choose another one, or log income to it first.",
  };
}

/** Escape as a browser reports it to the dialog on top. jsdom does not do this for key presses. */
export function pressEscape() {
  const dialog = screen.getAllByRole("dialog").at(-1);
  if (!dialog) {
    throw new Error("There is no open dialog");
  }
  fireEvent(dialog, createEvent("cancel", dialog, { cancelable: true }));
}

const WIDE = 1_000;
const PIXELS_PER_REM = 16;

let windowWidth = WIDE;
const mediaQueries = new Set<WidthQuery>();

/** Knows only one kind of media query, such as `(min-width: 48rem)`. */
class WidthQuery extends EventTarget {
  private readonly minWidth: number;

  constructor(readonly media: string) {
    super();
    const rem = media.match(/^\(min-width: (\d+)rem\)$/)?.[1];
    if (rem === undefined) {
      throw new Error(`Tests cannot answer the media query ${media}`);
    }
    this.minWidth = Number(rem) * PIXELS_PER_REM;
  }

  get matches() {
    return windowWidth >= this.minWidth;
  }
}

/** Stands in for `matchMedia`, which jsdom does not have. Every test starts in a wide window. */
export function mockWindowWidth() {
  windowWidth = WIDE;
  mediaQueries.clear();
  window.matchMedia = (media) => {
    const query = new WidthQuery(media);
    mediaQueries.add(query);
    return query as unknown as MediaQueryList;
  };
}

/** Changes the width of the window, in pixels. It changes nothing about the layout. */
export function setWindowWidth(width: number) {
  const matchedBefore = new Map([...mediaQueries].map((query) => [query, query.matches]));
  windowWidth = width;
  act(() => {
    for (const [query, didMatch] of matchedBefore) {
      if (query.matches !== didMatch) {
        query.dispatchEvent(new Event("change"));
      }
    }
  });
}
