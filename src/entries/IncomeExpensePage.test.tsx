import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Entry } from "../api/types";
import { ADJUSTMENT, EMPTY_OVERVIEW, WALLET } from "../test-helpers";
import { IncomeExpensePage } from "./IncomeExpensePage";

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

function renderPage(props: Partial<Parameters<typeof IncomeExpensePage>[0]> = {}) {
  render(
    <IncomeExpensePage
      categories={categories}
      state={{
        status: "ready",
        overview: {
          ...EMPTY_OVERVIEW,
          accounts: [WALLET],
          entries: [lunch],
          hasMore: true,
          recentlyAdded: [lunch],
          balanceCentavos: -1250,
        },
      }}
      section={createRef<HTMLElement>()}
      onTryAgain={() => {}}
      onShowMore={() => {}}
      onLog={() => {}}
      onGoToAccounts={() => {}}
      onEdit={() => {}}
      onDelete={() => {}}
      {...props}
    />,
  );
}

describe("IncomeExpensePage", () => {
  it("lists the entries with everything that can be done with them", async () => {
    const onLog = vi.fn();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onShowMore = vi.fn();
    renderPage({ onLog, onEdit, onDelete, onShowMore });

    await userEvent.click(screen.getByRole("button", { name: "Log entry" }));
    await userEvent.click(screen.getByRole("button", { name: /^Edit / }));
    await userEvent.click(screen.getByRole("button", { name: /^Delete / }));
    await userEvent.click(screen.getByRole("button", { name: "Show more" }));

    expect(onLog).toHaveBeenCalledOnce();
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(lunch);
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(lunch);
    expect(onShowMore).toHaveBeenCalledOnce();
  });

  it("lists a balance adjustment with only a button to delete it", async () => {
    const onDelete = vi.fn();
    renderPage({
      onDelete,
      state: {
        status: "ready",
        overview: {
          ...EMPTY_OVERVIEW,
          accounts: [WALLET],
          entries: [ADJUSTMENT],
          hasMore: false,
          recentlyAdded: [ADJUSTMENT],
          balanceCentavos: 20_000,
        },
      },
    });

    expect(screen.getByRole("listitem")).toHaveTextContent("Balance adjustment -₱150.00");
    expect(screen.queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Delete Balance adjustment/ }));

    expect(onDelete).toHaveBeenCalledExactlyOnceWith(ADJUSTMENT);
  });

  it("does not show the balance", () => {
    renderPage();

    expect(screen.queryByText("-₱12.50")).not.toBeInTheDocument();
  });

  it("says that an account is needed first when there are none, and leads to them", async () => {
    const onGoToAccounts = vi.fn();
    renderPage({
      onGoToAccounts,
      state: {
        status: "ready",
        overview: {
          ...EMPTY_OVERVIEW,
          accounts: [],
          entries: [],
          hasMore: false,
          recentlyAdded: [],
          balanceCentavos: 0,
        },
      },
    });

    expect(screen.getByText("You need an account before you can log an entry.")).toBeVisible();
    expect(screen.queryByText(/Nothing here yet/)).not.toBeInTheDocument();
    const [button, ...others] = screen.getAllByRole("button");
    expect(others).toEqual([]);
    expect(button).toHaveAccessibleName("Go to Accounts");
    expect(button).toHaveClass("bg-accent");
    await userEvent.click(button as HTMLElement);

    expect(onGoToAccounts).toHaveBeenCalledOnce();
  });

  it.each([
    [{ status: "loading" }],
    [{ status: "failed", message: "It did not open." }],
  ] as const)("offers neither to log nor to go to Accounts when %o", (state) => {
    renderPage({ state });

    expect(screen.queryByRole("button", { name: "Log entry" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Go to Accounts" })).not.toBeInTheDocument();
  });

  it("offers to log an entry only once the categories are loaded", () => {
    renderPage({ categories: null, state: { status: "loading" } });

    expect(screen.getByText("Loading your entries…")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Log entry" })).not.toBeInTheDocument();
  });

  it("invites the user to log a first entry when there are none", () => {
    renderPage({
      state: {
        status: "ready",
        overview: {
          ...EMPTY_OVERVIEW,
          accounts: [WALLET],
          entries: [],
          hasMore: false,
          recentlyAdded: [],
          balanceCentavos: 0,
        },
      },
    });

    expect(
      screen.getByText("Nothing here yet. Use the Log button to log your first entry."),
    ).toBeVisible();
  });
});
