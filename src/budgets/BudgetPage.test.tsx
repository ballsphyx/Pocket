import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import type { Budget } from "../api/types";
import type { OverviewState } from "../entries/use-overview";
import { DECEMBER, EMPTY_OVERVIEW, HOME_CREDIT_DUE } from "../test-helpers";
import { BudgetPage } from "./BudgetPage";

const EMPTY_TEXT = "You have no budgets yet. Add one to plan what you want to spend.";

const JANUARY: Budget = {
  ...DECEMBER,
  id: 2,
  name: "January",
  startDate: "2027-01-01",
  endDate: "2027-01-31",
  status: "upcoming",
  daysLeft: null,
  receivedCentavos: 0,
  spentCentavos: 0,
  notPlannedCentavos: 0,
  remainingCentavos: 2_000_000,
};

function readyWith(budgets: Budget[]): OverviewState {
  return { status: "ready", overview: { ...EMPTY_OVERVIEW, budgets } };
}

function createPage(props: Partial<Parameters<typeof BudgetPage>[0]> = {}) {
  return (
    <BudgetPage
      categories={categories}
      state={readyWith([DECEMBER, JANUARY])}
      section={createRef<HTMLElement>()}
      addedIds={[]}
      onTryAgain={() => {}}
      onAdd={() => {}}
      onEdit={() => {}}
      onCopy={() => {}}
      onDelete={() => {}}
      onAddDueLoans={() => {}}
      {...props}
    />
  );
}

function findRow(name: string) {
  const row = screen.getByRole("heading", { level: 3, name }).closest("li");
  return within(row as HTMLElement);
}

/** The names of the budgets that show their categories. */
function listShown() {
  return screen
    .queryAllByRole("button", { expanded: true })
    .map((button) => button.getAttribute("aria-label")?.replace("Hide categories, ", ""));
}

describe("BudgetPage", () => {
  it("lists the budgets in the given order, with a heading for each", () => {
    render(createPage());

    expect(screen.getByRole("heading", { level: 2, name: "Budgets" })).toBeVisible();
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(["December", "January"]);
  });

  it("shows the dates, the number of days, and what is spent and received", () => {
    render(createPage());

    const january = findRow("January");
    expect(january.getByText("Jan 1 – Jan 31, 2027")).toBeVisible();
    expect(january.getByText("31 days")).toBeVisible();
    expect(january.getByText("₱0.00 of ₱20,000.00 spent")).toBeVisible();
    expect(january.getByText("₱0.00 of ₱20,000.00 received")).toBeVisible();
    const december = findRow("December");
    expect(december.getByText("₱7,200.00 of ₱20,000.00 spent")).toBeVisible();
    expect(december.getByText("₱15,000.00 of ₱20,000.00 received")).toBeVisible();
  });

  it("says in words which budgets are current, and how long only those still go on", () => {
    const LAST_DAY: Budget = { ...DECEMBER, id: 3, name: "Trip", daysLeft: 1 };
    const NOVEMBER: Budget = {
      ...DECEMBER,
      id: 4,
      name: "November",
      status: "ended",
      daysLeft: null,
    };
    render(createPage({ state: readyWith([LAST_DAY, DECEMBER, JANUARY, NOVEMBER]) }));

    for (const [name, status, daysLeft] of [
      ["Trip", "Current", "Last day"],
      ["December", "Current", "8 days left"],
      ["January", "Upcoming", null],
      ["November", "Ended", null],
    ] as const) {
      const row = findRow(name);
      expect(row.getByText(status)).toBeVisible();
      if (daysLeft === null) {
        expect(row.queryByText(/days left|Last day/)).not.toBeInTheDocument();
      } else {
        expect(row.getByText(daysLeft)).toBeVisible();
      }
    }
  });

  it("keeps showing the same categories when the list is updated, and those of added budgets", async () => {
    const TRIP: Budget = { ...DECEMBER, id: 5, name: "Trip" };
    const { rerender } = render(createPage());
    await userEvent.click(screen.getByRole("button", { name: "Show categories, January" }));

    rerender(createPage({ state: readyWith([TRIP, DECEMBER, JANUARY]) }));
    expect(listShown()).toEqual(["December", "January"]);

    rerender(createPage({ state: readyWith([TRIP, DECEMBER, JANUARY]), addedIds: [TRIP.id] }));
    expect(listShown()).toEqual(["Trip", "December", "January"]);

    await userEvent.click(screen.getByRole("button", { name: "Hide categories, Trip" }));
    expect(listShown()).toEqual(["December", "January"]);
  });

  it("shows what is planned, in total and for each category", () => {
    render(createPage());

    const december = findRow("December");
    expect(december.getByText("Planned: ₱8,000.00")).toBeVisible();
    const items = december.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Food");
    expect(items[0]).toHaveTextContent("₱4,500.00 of ₱6,000.00 spent");
    expect(items[1]).toHaveTextContent("Transport");
    expect(items[1]).toHaveTextContent("₱2,200.00 of ₱2,000.00 spent");
  });

  it("shows loans with their labels among the planned expenses", () => {
    const loan = (category: string, label: string, isLoanDeleted: boolean) => ({
      category,
      label,
      isLoanDeleted,
      plannedCentavos: 150_000,
      spentCentavos: 0,
      leftCentavos: 150_000,
    });
    const plannedExpenses = [
      ...DECEMBER.plannedExpenses,
      loan("loan-2", "Ana's debt (deleted)", true),
      loan("loan-3", "Home Credit", false),
    ];
    render(createPage({ state: readyWith([{ ...DECEMBER, plannedExpenses }]) }));

    const items = findRow("December").getAllByRole("listitem");
    expect(items.map((item) => item.querySelector("p")?.textContent)).toEqual([
      "Food",
      "Transport",
      "Ana's debt (deleted)",
      "Home Credit",
    ]);
    expect(items[3]).toHaveTextContent("₱0.00 of ₱1,500.00 spent");
  });

  it("points out loans that are due and not planned, in neutral colors", async () => {
    const onAddDueLoans = vi.fn();
    const pointedOut: Budget = {
      ...JANUARY,
      dueNotPlanned: [
        HOME_CREDIT_DUE,
        { category: "loan-9", label: "Ana's debt", dueCentavos: 20_000 },
      ],
    };
    render(createPage({ state: readyWith([DECEMBER, pointedOut]), onAddDueLoans }));

    expect(findRow("December").queryByText("Due and not planned:")).not.toBeInTheDocument();
    const january = findRow("January");
    const heading = january.getByText("Due and not planned:");
    expect(heading).toBeVisible();
    expect(january.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Home Credit ₱1,500.00",
      "Ana's debt ₱200.00",
    ]);
    const box = heading.parentElement as HTMLElement;
    expect(box.outerHTML).not.toMatch(/danger|income/);
    await userEvent.click(january.getByRole("button", { name: "Add to this budget, January" }));

    expect(onAddDueLoans).toHaveBeenCalledExactlyOnceWith(pointedOut);
  });

  it("shows the categories of only the first budget at the start", async () => {
    render(createPage());
    expect(listShown()).toEqual(["December"]);
    expect(findRow("January").queryByRole("listitem")).not.toBeInTheDocument();

    const button = screen.getByRole("button", { name: "Show categories, January" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);
    expect(listShown()).toEqual(["December", "January"]);
    expect(findRow("January").getByText("Planned: ₱8,000.00")).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Hide categories, December" }));
    expect(listShown()).toEqual(["January"]);
    expect(findRow("December").queryByText("Planned: ₱8,000.00")).not.toBeInTheDocument();
  });

  it("invites the user to add a budget when there are none", () => {
    render(createPage({ state: readyWith([]) }));

    expect(screen.getByText(EMPTY_TEXT)).toBeVisible();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it.each([
    ["with", [DECEMBER]],
    ["without", []],
  ])("has one main action, which adds a budget, %s budgets", async (_, budgets) => {
    const onAdd = vi.fn();
    render(createPage({ state: readyWith(budgets), onAdd }));

    const mainActions = screen
      .getAllByRole("button")
      .filter((button) => button.classList.contains("bg-accent"));
    expect(mainActions.map((button) => button.textContent)).toEqual(["Add budget"]);
    await userEvent.click(screen.getByRole("button", { name: "Add budget" }));

    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("says that budgets are loading, without a way to add one", () => {
    render(createPage({ categories: null, state: { status: "loading" } }));

    expect(screen.getByText("Loading your budgets…")).toBeVisible();
    expect(screen.queryByText(EMPTY_TEXT)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add budget" })).not.toBeInTheDocument();
  });

  it("shows a failure with only a way to try again", async () => {
    const onTryAgain = vi.fn();
    render(createPage({ state: { status: "failed", message: "It did not open." }, onTryAgain }));

    expect(screen.getByRole("alert")).toHaveTextContent("It did not open.");
    expect(screen.queryByText(EMPTY_TEXT)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add budget" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(onTryAgain).toHaveBeenCalledOnce();
  });

  it.each(["Edit", "Copy", "Delete"] as const)(
    "offers to %s each budget, with its name and dates for screen readers",
    async (action) => {
      const onAction = vi.fn();
      render(createPage({ [`on${action}`]: onAction }));

      await userEvent.click(
        screen.getByRole("button", { name: `${action} January, Jan 1 – Jan 31, 2027` }),
      );

      expect(onAction).toHaveBeenCalledExactlyOnceWith(JANUARY);
    },
  );
});
