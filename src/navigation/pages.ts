export type Page = "home" | "incomeExpense" | "accounts";

/** What each page is called, on its button and for screen readers. */
export const PAGE_NAMES: Record<Page, string> = {
  home: "Home",
  incomeExpense: "Income/Expense",
  accounts: "Accounts",
};
