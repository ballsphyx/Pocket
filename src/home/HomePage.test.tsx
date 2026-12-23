import { render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Entry, Overview } from "../api/types";
import { HomePage } from "./HomePage";

const lunch: Entry = {
  id: 1,
  entryType: "expense",
  amountCentavos: 1250,
  category: "food",
  note: "Lunch",
  occurredAt: "2026-12-23T18:30",
};
const salary: Entry = {
  id: 2,
  entryType: "income",
  amountCentavos: 200_000,
  category: "salary",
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
      {...props}
    />,
  );
}

function renderOverview(overview: Partial<Overview>) {
  renderPage({
    state: {
      status: "ready",
      overview: { entries: [], hasMore: false, recentlyAdded: [], balanceCentavos: 0, ...overview },
    },
  });
}

describe("HomePage", () => {
  it("shows the balance first, and then the entries added last in the given order", () => {
    renderOverview({
      entries: [lunch, salary],
      recentlyAdded: [salary, lunch],
      balanceCentavos: 198_750,
    });

    const balance = screen.getByRole("region", { name: "Total Balance" });
    const list = screen.getByRole("region", { name: "Recently added" });
    expect(balance).toHaveTextContent("₱1,987.50");
    expect(balance.compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("December pay");
    expect(rows[1]).toHaveTextContent("Lunch");
  });

  it("offers nothing to do with the entries, even when there are more", () => {
    renderOverview({ entries: [lunch], hasMore: true, recentlyAdded: [lunch] });

    expect(screen.getByText("Lunch")).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shortens notes", () => {
    renderOverview({ recentlyAdded: [lunch] });

    expect(screen.getByText("Lunch")).toHaveClass("line-clamp-2");
  });

  it("shows zero and where to start when there are no entries", () => {
    renderOverview({});

    expect(screen.getByText("₱0.00")).toBeVisible();
    expect(
      screen.getByText("Nothing here yet. Open Income/Expense to log your first entry."),
    ).toBeVisible();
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
