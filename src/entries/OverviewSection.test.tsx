import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Overview } from "../api/types";
import { OverviewSection } from "./OverviewSection";

const overview: Overview = {
  accounts: [],
  entries: [],
  hasMore: false,
  recentlyAdded: [],
  balanceCentavos: 0,
};

function renderSection(props: Partial<Parameters<typeof OverviewSection>[0]> = {}) {
  const section = createRef<HTMLElement>();
  render(
    <OverviewSection
      heading="Entries"
      loadingText="Loading your entries…"
      state={{ status: "ready", overview }}
      section={section}
      onTryAgain={() => {}}
      {...props}
    >
      {({ balanceCentavos }) => <p>The list for {balanceCentavos}</p>}
    </OverviewSection>,
  );
  return section;
}

describe("OverviewSection", () => {
  it("shows its heading, and the list once entries are ready", () => {
    renderSection();

    expect(screen.getByRole("region", { name: "Entries" })).toBeVisible();
    expect(screen.getByRole("heading", { level: 2, name: "Entries" })).toBeVisible();
    expect(screen.getByText("The list for 0")).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows a button beside the heading when it is given one", () => {
    renderSection({ action: <button type="button">Log</button> });

    expect(screen.getByRole("button", { name: "Log" })).toBeVisible();
  });

  it("says that entries are loading, without a list", () => {
    renderSection({ state: { status: "loading" } });

    expect(screen.getByText("Loading your entries…")).toBeVisible();
    expect(screen.queryByText(/The list/)).not.toBeInTheDocument();
  });

  it("uses the loading text of its page", () => {
    renderSection({ state: { status: "loading" }, loadingText: "Loading your accounts…" });

    expect(screen.getByText("Loading your accounts…")).toBeVisible();
    expect(screen.queryByText("Loading your entries…")).not.toBeInTheDocument();
  });

  it("shows a failure without a list, and offers to try again", async () => {
    const onTryAgain = vi.fn();
    renderSection({ state: { status: "failed", message: "It did not open." }, onTryAgain });

    expect(screen.getByRole("alert")).toHaveTextContent("It did not open.");
    expect(screen.queryByText(/The list/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(onTryAgain).toHaveBeenCalledOnce();
  });

  it("can receive focus, but not with Tab", async () => {
    const section = renderSection();

    await userEvent.tab();
    expect(section.current).not.toHaveFocus();
    section.current?.focus();

    expect(screen.getByRole("region", { name: "Entries" })).toHaveFocus();
  });
});
