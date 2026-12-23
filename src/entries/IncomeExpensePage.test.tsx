import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Entry } from "../api/types";
import { IncomeExpensePage } from "./IncomeExpensePage";

const lunch: Entry = {
  id: 1,
  entryType: "expense",
  amountCentavos: 1250,
  category: "food",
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

  it("does not show the balance", () => {
    renderPage();

    expect(screen.queryByText("-₱12.50")).not.toBeInTheDocument();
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
        overview: { entries: [], hasMore: false, recentlyAdded: [], balanceCentavos: 0 },
      },
    });

    expect(
      screen.getByText("Nothing here yet. Use the Log button to log your first entry."),
    ).toBeVisible();
  });
});
