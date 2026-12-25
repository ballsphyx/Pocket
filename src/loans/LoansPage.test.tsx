import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Loan, LoanDetails } from "../api/types";
import type { OverviewState } from "../entries/use-overview";
import { ANA, BEN, EMPTY_OVERVIEW, HOME_CREDIT, HOME_CREDIT_DETAILS } from "../test-helpers";
import { LoansPage } from "./LoansPage";

const EMPTY_TEXT =
  "You have no loans yet. Add one to keep track of what you owe and what others owe you.";

function readyWith(loans: Loan[], openLoan: LoanDetails | null = null): OverviewState {
  return { status: "ready", overview: { ...EMPTY_OVERVIEW, loans, openLoan } };
}

function renderPage(props: Partial<Parameters<typeof LoansPage>[0]> = {}) {
  render(
    <LoansPage
      state={readyWith([HOME_CREDIT, ANA, BEN])}
      section={createRef<HTMLElement>()}
      onTryAgain={() => {}}
      onAdd={() => {}}
      onOpen={() => {}}
      onClose={() => {}}
      onPay={() => {}}
      onEdit={() => {}}
      onDelete={() => {}}
      onDeletePayment={() => {}}
      historySection={createRef<HTMLDivElement>()}
      {...props}
    />,
  );
}

const addButton = () => screen.queryByRole("button", { name: "Add loan" });

describe("LoansPage", () => {
  it("lists the loans in the given order", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 2, name: "Loans" })).toBeVisible();
    const names = screen.getAllByRole("heading", { level: 3 });
    expect(names.map((name) => name.textContent)).toEqual(["Home Credit", "Ana", "Ben"]);
  });

  it("has adding a loan as its only main action", async () => {
    const onAdd = vi.fn();
    renderPage({ onAdd });

    const main = screen.getAllByRole("button").filter((button) => button.matches(".bg-accent"));
    expect(main).toEqual([addButton()]);
    await userEvent.click(addButton() as HTMLElement);
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("says what loans are for when there are none", () => {
    renderPage({ state: readyWith([]) });

    expect(screen.getByText(EMPTY_TEXT)).toBeVisible();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(addButton()).toBeVisible();
  });

  it("shows the open loan instead of the list", () => {
    renderPage({ state: readyWith([HOME_CREDIT], HOME_CREDIT_DETAILS) });

    expect(screen.getByRole("region", { name: "Home Credit" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Loans" })).not.toBeInTheDocument();
    expect(addButton()).not.toBeInTheDocument();
  });

  it("only says that it is loading until the loans are there", () => {
    renderPage({ state: { status: "loading" } });

    expect(screen.getByText("Loading your loans…")).toBeVisible();
    expect(screen.queryByText(EMPTY_TEXT)).not.toBeInTheDocument();
    expect(addButton()).not.toBeInTheDocument();
  });

  it("explains a failure and offers to try again", async () => {
    const onTryAgain = vi.fn();
    renderPage({ state: { status: "failed", message: "It could not be opened." }, onTryAgain });

    expect(screen.getByRole("alert")).toHaveTextContent("It could not be opened.");
    expect(addButton()).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onTryAgain).toHaveBeenCalledOnce();
  });
});
