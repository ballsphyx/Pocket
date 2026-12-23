import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NavigationBar } from "./NavigationBar";

function createBar(props: Partial<Parameters<typeof NavigationBar>[0]> = {}) {
  return <NavigationBar form="full" page="home" onChoosePage={() => {}} {...props} />;
}

function pageButton() {
  return screen.getByRole("button", { name: "Income/Expense" });
}

describe("NavigationBar", () => {
  it("has one page button, with an icon, that opens Income/Expense", async () => {
    const onChoosePage = vi.fn();
    render(createBar({ onChoosePage }));

    const bar = screen.getByRole("navigation", { name: "Main" });
    const buttons = within(bar).getAllByRole("button");
    expect(buttons).toHaveLength(1);
    const [button] = buttons as [HTMLElement];
    expect(button).toHaveAccessibleName("Income/Expense");
    expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    await userEvent.click(button);

    expect(onChoosePage).toHaveBeenCalledExactlyOnceWith("incomeExpense");
  });

  it("marks Income/Expense, in solid white, only while it is open", () => {
    const { rerender } = render(createBar({ page: "incomeExpense" }));
    expect(pageButton()).toHaveAttribute("aria-current", "page");
    expect(pageButton()).toHaveClass("bg-ink", "text-canvas");

    rerender(createBar({ page: "home" }));

    expect(pageButton()).not.toHaveAttribute("aria-current");
    expect(pageButton()).not.toHaveClass("bg-ink");
  });

  it("shows only icons in the strip, with the same names and marks", () => {
    render(createBar({ form: "strip", page: "incomeExpense" }));

    expect(within(pageButton()).getByText("Income/Expense")).toHaveClass("sr-only");
    expect(pageButton()).toHaveAttribute("aria-current", "page");
    expect(pageButton()).toHaveClass("bg-ink", "text-canvas");
  });

  it("has a tooltip in the strip", async () => {
    render(createBar({ form: "strip" }));

    await userEvent.hover(pageButton());

    expect(screen.getByRole("tooltip")).toHaveTextContent("Income/Expense");
  });

  it.each(["full", "overPage"] as const)("has no tooltip beside the label when %s", async (form) => {
    render(createBar({ form }));

    await userEvent.hover(pageButton());

    expect(within(pageButton()).getByText("Income/Expense")).not.toHaveClass("sr-only");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("can only be reached while it is shown", () => {
    const { rerender } = render(createBar({ form: "hidden" }));
    const bar = pageButton().closest("nav");
    expect(bar).toHaveAttribute("inert");
    expect(bar).toHaveClass("invisible");

    for (const form of ["full", "strip", "overPage"] as const) {
      rerender(createBar({ form }));
      expect(bar).not.toHaveAttribute("inert");
      expect(bar).not.toHaveClass("invisible");
    }
  });

  it("is glass that blurs what is behind it only over the page", () => {
    const { rerender } = render(createBar({ form: "overPage" }));
    const bar = screen.getByRole("navigation");
    expect(bar).toHaveClass("glass-floating");

    rerender(createBar({ form: "full" }));

    expect(bar).toHaveClass("glass");
    expect(bar).not.toHaveClass("glass-floating");
  });
});
