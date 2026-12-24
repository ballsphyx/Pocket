import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Account } from "../api/types";
import type { OverviewState } from "../entries/use-overview";
import { GCASH, WALLET } from "../test-helpers";
import { AccountsPage } from "./AccountsPage";

const EMPTY_TEXT =
  "You have no accounts yet. Add one for your cash, each e-wallet, and each bank account.";

function readyWith(accounts: Account[]): OverviewState {
  return {
    status: "ready",
    overview: { accounts, entries: [], hasMore: false, recentlyAdded: [], balanceCentavos: 0 },
  };
}

function renderPage(props: Partial<Parameters<typeof AccountsPage>[0]> = {}) {
  render(
    <AccountsPage
      state={readyWith([WALLET, GCASH])}
      section={createRef<HTMLElement>()}
      startAccountId={null}
      startRow={createRef<HTMLLIElement>()}
      onTryAgain={() => {}}
      onAdd={() => {}}
      onEdit={() => {}}
      onDelete={() => {}}
      {...props}
    />,
  );
}

function listMainActions() {
  return screen
    .queryAllByRole("button")
    .filter((button) => button.classList.contains("bg-ink"))
    .map((button) => button.textContent);
}

describe("AccountsPage", () => {
  it.each([
    { opened: "at an account", startAccountId: GCASH.id, focusable: ["GCash, E-wallet, ₱900.00"] },
    { opened: "at one that is gone", startAccountId: 99, focusable: [] },
    { opened: "in another way", startAccountId: null, focusable: [] },
  ])("lets the row of only that account have focus when opened $opened", ({
    startAccountId,
    focusable,
  }) => {
    const startRow = createRef<HTMLLIElement>();
    renderPage({ startAccountId, startRow });

    const rows = screen.getAllByRole("listitem").filter((row) => row.hasAttribute("tabindex"));
    expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual(focusable);
    expect(startRow.current).toBe(rows[0] ?? null);
  });

  it("lists the accounts in the given order", () => {
    renderPage();

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Wallet");
    expect(rows[1]).toHaveTextContent("GCash");
    expect(screen.queryByText(EMPTY_TEXT)).not.toBeInTheDocument();
  });

  it("invites the user to add an account when there are none", () => {
    renderPage({ state: readyWith([]) });

    expect(screen.getByText(EMPTY_TEXT)).toBeVisible();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it.each([
    ["with", [WALLET]],
    ["without", []],
  ])("has one main action, which adds an account, %s accounts", async (_, accounts) => {
    const onAdd = vi.fn();
    renderPage({ state: readyWith(accounts), onAdd });

    expect(listMainActions()).toEqual(["Add account"]);
    await userEvent.click(screen.getByRole("button", { name: "Add account" }));

    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("says that accounts are loading, and not that there are none", () => {
    renderPage({ state: { status: "loading" } });

    expect(screen.getByText("Loading your accounts…")).toBeVisible();
    expect(screen.queryByText(EMPTY_TEXT)).not.toBeInTheDocument();
  });

  it("shows a failure with a way to try again, and not that there are none", async () => {
    const onTryAgain = vi.fn();
    renderPage({ state: { status: "failed", message: "It did not open." }, onTryAgain });

    expect(screen.getByRole("alert")).toHaveTextContent("It did not open.");
    expect(screen.queryByText(EMPTY_TEXT)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(onTryAgain).toHaveBeenCalledOnce();
  });
});
