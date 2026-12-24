import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Entry, Overview } from "../api/types";
import { ADJUSTMENT, GCASH, WALLET } from "../test-helpers";
import { HomePage } from "./HomePage";

const lunch: Entry = {
  id: 1,
  entryType: "expense",
  amountCentavos: 1250,
  category: "food",
  accountId: 1,
  toAccountId: null,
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
  note: "December pay",
  occurredAt: "2026-12-01T09:05",
};

function renderPage(props: Partial<Parameters<typeof HomePage>[0]> = {}) {
  render(
    <HomePage
      categories={categories}
      state={{ status: "loading" }}
      section={createRef<HTMLElement>()}
      onTryAgain={() => {}}
      onOpenAccount={() => {}}
      onGoToAccounts={() => {}}
      {...props}
    />,
  );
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

  it("offers nothing to do with the entries, even when there are more", () => {
    renderOverview({ entries: [lunch], hasMore: true, recentlyAdded: [lunch] });

    expect(screen.getByText("Lunch")).toBeVisible();
    const list = within(screen.getByRole("region", { name: "Recently added" }));
    expect(list.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows balance adjustments in the order given, without a button", () => {
    renderOverview({ recentlyAdded: [ADJUSTMENT, lunch] });

    const list = within(screen.getByRole("region", { name: "Recently added" }));
    const rows = list.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent(/Wallet\s*Balance adjustment -₱150\.00/);
    expect(rows[1]).toHaveTextContent("Lunch");
    expect(list.queryByRole("button")).not.toBeInTheDocument();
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

  it("shows zero and where to start when there are no entries", () => {
    renderOverview({});

    expect(
      within(screen.getByRole("region", { name: "Total Balance" })).getByText("₱0.00"),
    ).toBeVisible();
    expect(
      screen.getByText("Nothing here yet. Open Income/Expense to log your first entry."),
    ).toBeVisible();
  });

  it("invites the user to add an account first when there are none", async () => {
    const onGoToAccounts = vi.fn();
    renderOverview({ accounts: [] }, { onGoToAccounts });

    expect(
      screen.getByText(
        "You have no accounts yet. Add one on the Accounts page to start logging.",
      ),
    ).toBeVisible();
    expect(screen.getByText("Nothing here yet.")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Accounts" })).not.toBeInTheDocument();
    const [button, ...others] = screen.getAllByRole("button");
    expect(others).toEqual([]);
    expect(button).toHaveAccessibleName("Go to Accounts");
    expect(button).toHaveClass("bg-ink");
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
