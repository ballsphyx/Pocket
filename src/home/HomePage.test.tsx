import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Entry, Overview } from "../api/types";
import { ADJUSTMENT, DECEMBER, EMPTY_OVERVIEW, GCASH, HOME_CREDIT, WALLET } from "../test-helpers";
import { HomePage } from "./HomePage";

const lunch: Entry = {
  id: 1,
  entryType: "expense",
  amountCentavos: 1250,
  category: "food",
  accountId: 1,
  toAccountId: null,
  loanId: null,
  note: "Lunch",
  occurredAt: "2026-12-23T18:30",
};
const salary: Entry = {
  id: 2,
  entryType: "income",
  amountCentavos: 200_000,
  category: "salary",
  accountId: 1,
  toAccountId: null,
  loanId: null,
  note: "December pay",
  occurredAt: "2026-12-01T09:05",
};

function createPage(props: Partial<Parameters<typeof HomePage>[0]> = {}) {
  return (
    <HomePage
      categories={categories}
      state={{ status: "loading" }}
      section={createRef<HTMLElement>()}
      onTryAgain={() => {}}
      onOpenAccount={() => {}}
      onGoToAccounts={() => {}}
      onGoToBudgets={() => {}}
      onGoToEntries={() => {}}
      onGoToLoans={() => {}}
      {...props}
    />
  );
}

function renderPage(props?: Partial<Parameters<typeof HomePage>[0]>) {
  return render(createPage(props));
}

function renderOverview(
  overview: Partial<Overview>,
  props: Partial<Parameters<typeof HomePage>[0]> = {},
) {
  renderPage({
    ...props,
    state: {
      status: "ready",
      overview: {
        ...EMPTY_OVERVIEW,
        accounts: [WALLET],
        entries: [],
        hasMore: false,
        recentlyAdded: [],
        balanceCentavos: 0,
        ...overview,
      },
    },
  });
}

describe("HomePage", () => {
  it("shows the balance first, then the accounts, and then the entries added last in the given order", () => {
    renderOverview({
      accounts: [WALLET, GCASH],
      entries: [lunch, salary],
      recentlyAdded: [salary, lunch],
      balanceCentavos: 198_750,
    });

    const balance = screen.getByRole("region", { name: "Total Balance" });
    const list = screen.getByRole("region", { name: "Recently added" });
    expect(balance).toHaveTextContent("₱1,987.50");
    const cards = screen.getByRole("list", { name: "Accounts" });
    expect(within(cards).getAllByRole("listitem")).toHaveLength(2);
    expect(balance.compareDocumentPosition(cards)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(cards.compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("December pay");
    expect(rows[1]).toHaveTextContent("Lunch");
  });

  it("shows the account of each entry", () => {
    renderOverview({ recentlyAdded: [lunch] });

    expect(
      within(screen.getByRole("region", { name: "Recently added" })).getByRole("listitem"),
    ).toHaveTextContent("Wallet");
  });

  it("only leads to all entries, even when there are more", async () => {
    const onGoToEntries = vi.fn();
    renderOverview(
      { entries: [lunch], hasMore: true, recentlyAdded: [lunch] },
      { onGoToEntries },
    );

    expect(screen.getByText("Lunch")).toBeVisible();
    const list = within(screen.getByRole("region", { name: "Recently added" }));
    const button = list.getByRole("button");
    expect(button).toHaveAccessibleName("See all entries");
    expect(button).toHaveTextContent("See all");
    expect(button).not.toHaveClass("bg-accent");
    await userEvent.click(button);

    expect(onGoToEntries).toHaveBeenCalledOnce();
  });

  it("shows balance adjustments in the order given, without a button of their own", () => {
    renderOverview({ recentlyAdded: [ADJUSTMENT, lunch] });

    const list = within(screen.getByRole("region", { name: "Recently added" }));
    const rows = list.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent(/Wallet\s*Balance adjustment -₱150\.00/);
    expect(rows[1]).toHaveTextContent("Lunch");
    expect(within(rows[0] as HTMLElement).queryByRole("button")).not.toBeInTheDocument();
  });

  it("passes on the account whose card is pressed", async () => {
    const onOpenAccount = vi.fn();
    const onGoToAccounts = vi.fn();
    renderOverview({ accounts: [WALLET, GCASH] }, { onOpenAccount, onGoToAccounts });

    await userEvent.click(screen.getByRole("button", { name: /^GCash/ }));

    expect(onOpenAccount).toHaveBeenCalledExactlyOnceWith(GCASH);
    expect(onGoToAccounts).not.toHaveBeenCalled();
  });

  it("has nothing to press or focus in the Total Balance", () => {
    renderOverview({ accounts: [WALLET], balanceCentavos: 20_000 });

    const total = screen.getByRole("region", { name: "Total Balance" });
    expect(within(total).queryByRole("button")).not.toBeInTheDocument();
    expect(within(total).queryByRole("textbox")).not.toBeInTheDocument();
    expect(total).not.toHaveAttribute("tabindex");
    expect(total.querySelector("[tabindex]")).toBeNull();
  });

  it("shortens notes", () => {
    renderOverview({ recentlyAdded: [lunch] });

    expect(screen.getByText("Lunch")).toHaveClass("line-clamp-2");
  });

  it("shows zero and where to start when there are no entries", async () => {
    const onGoToEntries = vi.fn();
    renderOverview({}, { onGoToEntries });

    expect(
      within(screen.getByRole("region", { name: "Total Balance" })).getByText("₱0.00"),
    ).toBeVisible();
    expect(
      screen.getByText("Nothing here yet. Open Income/Expense to log your first entry."),
    ).toBeVisible();
    const list = within(screen.getByRole("region", { name: "Recently added" }));
    const button = list.getByRole("button");
    expect(button).toHaveAccessibleName("Go to Income/Expense");
    await userEvent.click(button);

    expect(onGoToEntries).toHaveBeenCalledOnce();
  });

  it("invites the user to add an account first when there are none", async () => {
    const onGoToAccounts = vi.fn();
    renderOverview({ accounts: [], loans: [] }, { onGoToAccounts });

    expect(
      screen.getByText(
        "You have no accounts yet. Add one on the Accounts page to start logging.",
      ),
    ).toBeVisible();
    expect(screen.getByText("Nothing here yet.")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Accounts" })).not.toBeInTheDocument();
    const [button, ...others] = screen.getAllByRole("button");
    expect(others).toEqual([
      screen.getByRole("button", { name: "Go to Budget" }),
      screen.getByRole("button", { name: "Go to Loans" }),
      screen.getByRole("button", { name: "Go to Income/Expense" }),
    ]);
    expect(button).toHaveAccessibleName("Go to Accounts");
    expect(button).toHaveClass("bg-accent");
    // There is only one main action
    for (const other of others) {
      expect(other).not.toHaveClass("bg-accent");
    }
    await userEvent.click(button as HTMLElement);

    expect(onGoToAccounts).toHaveBeenCalledOnce();
  });

  it("leads to all accounts when there are more than 4", async () => {
    const onGoToAccounts = vi.fn();
    renderOverview(
      { accounts: [1, 2, 3, 4, 5].map((id) => ({ ...WALLET, id, name: `Account ${id}` })) },
      { onGoToAccounts },
    );

    await userEvent.click(screen.getByRole("button", { name: "See more" }));

    expect(onGoToAccounts).toHaveBeenCalledOnce();
  });

  it.each([
    [{ status: "loading" }],
    [{ status: "failed", message: "It did not open." }],
  ] as const)("shows no accounts, and does not say that there are none, when %o", (state) => {
    renderPage({ state });

    expect(screen.queryByRole("list", { name: "Accounts" })).not.toBeInTheDocument();
    expect(screen.queryByText(/no accounts yet/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Go to Accounts" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "See more" })).not.toBeInTheDocument();
  });

  it("shows the current budget between the accounts and the entries, and leads to all budgets", async () => {
    const onGoToBudgets = vi.fn();
    renderOverview({ recentlyAdded: [lunch], budgets: [DECEMBER] }, { onGoToBudgets });

    const cards = screen.getByRole("list", { name: "Accounts" });
    const budget = screen.getByRole("region", { name: "Budget" });
    const list = screen.getByRole("region", { name: "Recently added" });
    expect(within(budget).getByRole("heading", { name: "December" })).toBeVisible();
    expect(cards.compareDocumentPosition(budget)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(budget.compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await userEvent.click(within(budget).getByRole("button", { name: "See all budgets" }));

    expect(onGoToBudgets).toHaveBeenCalledOnce();
  });

  it("shows the loans between the budget and the entries, and leads to all loans", async () => {
    const onGoToLoans = vi.fn();
    renderOverview({ budgets: [DECEMBER], loans: [HOME_CREDIT] }, { onGoToLoans });

    const budget = screen.getByRole("region", { name: "Budget" });
    const loans = screen.getByRole("region", { name: "Loans" });
    const list = screen.getByRole("region", { name: "Recently added" });
    expect(within(loans).getByText("₱1,500.00")).toBeVisible();
    expect(budget.compareDocumentPosition(loans)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(loans.compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await userEvent.click(within(loans).getByRole("button", { name: "See all loans" }));

    expect(onGoToLoans).toHaveBeenCalledOnce();
  });

  it.each([
    [{ status: "loading" }, 0],
    [{ status: "failed", message: "It did not open." }, 1],
  ] as const)("shows only the entries' panel when %o", (state, buttonCount) => {
    renderPage({ state });

    expect(screen.getAllByRole("region")).toEqual([
      screen.getByRole("region", { name: "Recently added" }),
    ]);
    expect(screen.queryAllByRole("button", { name: "Try again" })).toHaveLength(buttonCount);
    expect(screen.queryAllByRole("button")).toHaveLength(buttonCount);
    expect(screen.queryByText(/no budget for today/)).not.toBeInTheDocument();
  });

  it("keeps focus on the entries when the budget appears before them", () => {
    const { rerender } = renderPage();
    const list = screen.getByRole("region", { name: "Recently added" });
    list.focus();

    rerender(
      createPage({
        state: { status: "ready", overview: { ...EMPTY_OVERVIEW, budgets: [DECEMBER] } },
      }),
    );

    expect(screen.getByRole("region", { name: "Budget" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Recently added" })).toBe(list);
    expect(list).toHaveFocus();
  });

  it("shows a negative balance", () => {
    renderOverview({ recentlyAdded: [lunch], balanceCentavos: -3_000 });

    expect(screen.getByText("-₱30.00")).toHaveClass("text-danger");
  });

  it("shows no balance and no empty list while loading", () => {
    renderPage({ categories: null, state: { status: "loading" } });

    expect(screen.getByText("Loading your entries…")).toBeVisible();
    expect(screen.queryByText("Total Balance")).not.toBeInTheDocument();
    expect(screen.queryByText(/Nothing here yet/)).not.toBeInTheDocument();
  });

  it("shows no balance and no empty list after a failure", () => {
    renderPage({ state: { status: "failed", message: "It did not open." } });

    expect(screen.getByRole("alert")).toHaveTextContent("It did not open.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    expect(screen.queryByText("Total Balance")).not.toBeInTheDocument();
    expect(screen.queryByText(/Nothing here yet/)).not.toBeInTheDocument();
  });
});
