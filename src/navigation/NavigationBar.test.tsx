import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NavigationBar } from "./NavigationBar";

function createBar(props: Partial<Parameters<typeof NavigationBar>[0]> = {}) {
  return (
    <NavigationBar
      form="full"
      page="home"
      onToggle={() => {}}
      onChoosePage={() => {}}
      look={{ mode: "dark", theme: "standard" }}
      unsavedParts={[]}
      onSwitchMode={() => {}}
      onSwitchTheme={() => {}}
      {...props}
    />
  );
}

function pageButton() {
  return screen.getByRole("button", { name: "Income/Expense" });
}

describe("NavigationBar", () => {
  it("has a button with an icon for Home, Income/Expense, Accounts, Budget, and Loans, in that order", async () => {
    const onChoosePage = vi.fn();
    render(createBar({ onChoosePage }));

    const bar = screen.getByRole("navigation", { name: "Main" });
    // The last one is the toggle for the mode
    const buttons = within(bar).getAllByRole("button").slice(0, -1);
    expect(buttons).toHaveLength(5);
    const [home, incomeExpense, accounts, budget, loans] = buttons as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ];
    expect(home).toHaveAccessibleName("Home");
    expect(incomeExpense).toHaveAccessibleName("Income/Expense");
    expect(accounts).toHaveAccessibleName("Accounts");
    expect(budget).toHaveAccessibleName("Budget");
    expect(loans).toHaveAccessibleName("Loans");
    for (const button of buttons) {
      expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }

    await userEvent.click(home);
    expect(onChoosePage).toHaveBeenLastCalledWith("home");
    await userEvent.click(incomeExpense);
    expect(onChoosePage).toHaveBeenLastCalledWith("incomeExpense");
    await userEvent.click(accounts);
    expect(onChoosePage).toHaveBeenLastCalledWith("accounts");
    await userEvent.click(budget);
    expect(onChoosePage).toHaveBeenLastCalledWith("budget");
    await userEvent.click(loans);
    expect(onChoosePage).toHaveBeenLastCalledWith("loans");
    expect(onChoosePage).toHaveBeenCalledTimes(5);
  });

  it.each(["full", "strip", "overPage", "hidden"] as const)("has Loans as the last page when %s", (form) => {
    render(createBar({ form, page: "loans" }));

    const last = within(screen.getByRole("navigation", { hidden: true }))
      .getAllByRole("button", { hidden: true })
      // The one after it is the toggle for the mode
      .at(-2);
    expect(last).toHaveTextContent("Loans");
    expect(last).toHaveAttribute("aria-current", "page");
  });

  it.each(["full", "strip", "overPage"] as const)("has both toggles after every page, the one for the mode first, when %s", async (form) => {
    const onSwitchMode = vi.fn();
    const onSwitchTheme = vi.fn();
    const onToggle = vi.fn();
    const props = { form, onSwitchMode, onSwitchTheme, onToggle };
    const { rerender } = render(createBar(props));

    const bar = within(screen.getByRole("navigation", { name: "Main" }));
    const toggle = bar.getByRole("switch", { name: "Sakura Mode" });
    const modeToggle = bar.getByRole("button", { name: "Dark Mode" });
    expect(bar.getAllByRole("button").at(-1)).toBe(modeToggle);
    expect(modeToggle.compareDocumentPosition(toggle)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await userEvent.click(modeToggle);
    expect(onSwitchMode).toHaveBeenCalledExactlyOnceWith("light");
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    expect(onSwitchTheme).toHaveBeenLastCalledWith("sakura");

    rerender(createBar({ ...props, look: { mode: "light", theme: "sakura" } }));
    expect(toggle).toBeChecked();
    expect(modeToggle).toHaveAccessibleName("Light Mode");
    await userEvent.click(toggle);
    expect(onSwitchTheme).toHaveBeenLastCalledWith("standard");
    expect(onToggle).not.toHaveBeenCalled();
  });

  it.each([
    ["button", "Dark Mode"],
    ["switch", "Sakura Mode"],
  ] as const)("keeps the %s for %s and its focus when it changes its form", (role, name) => {
    const { rerender } = render(createBar({ unsavedParts: ["mode", "theme"] }));
    const toggle = screen.getByRole(role, { name });
    toggle.focus();

    for (const form of ["strip", "overPage", "strip", "full"] as const) {
      rerender(createBar({ form, unsavedParts: ["mode", "theme"] }));
      expect(screen.getByRole(role, { name })).toBe(toggle);
      expect(toggle).toHaveFocus();
      expect(toggle).toHaveAccessibleDescription(/Not saved/);
      expect(screen.getByText(name).classList.contains("sr-only")).toBe(form === "strip");
    }
  });

  it("does not move the toggles up or down with the page buttons", () => {
    const { rerender } = render(createBar());
    const toggle = screen.getByRole("switch", { name: "Sakura Mode" });
    const modeToggle = screen.getByRole("button", { name: "Dark Mode" });
    expect(toggle.closest(".sliding")).toContainElement(modeToggle);

    for (const form of ["full", "strip", "overPage"] as const) {
      rerender(createBar({ form }));
      expect(toggle.closest(".sliding")).toHaveClass("bottom-0");
      expect(toggle.closest(".sliding")?.className).not.toContain("translate-y");
    }
  });

  it.each(["full", "strip"] as const)("marks only the open page when %s", (form) => {
    render(createBar({ form, page: "accounts" }));

    const accounts = screen.getByRole("button", { name: "Accounts" });
    expect(accounts).toHaveAttribute("aria-current", "page");
    expect(accounts).toHaveClass("bg-accent", "text-canvas");
    expect(pageButton()).not.toHaveAttribute("aria-current");
    expect(pageButton()).not.toHaveClass("bg-accent");
  });

  it("marks Income/Expense, in solid white, only while it is open", () => {
    const { rerender } = render(createBar({ page: "incomeExpense" }));
    expect(pageButton()).toHaveAttribute("aria-current", "page");
    expect(pageButton()).toHaveClass("bg-accent", "text-canvas");

    rerender(createBar({ page: "home" }));

    expect(pageButton()).not.toHaveAttribute("aria-current");
    expect(pageButton()).not.toHaveClass("bg-accent");
  });

  it("shows only icons in the strip, with the same names and marks", () => {
    render(createBar({ form: "strip", page: "incomeExpense" }));

    expect(within(pageButton()).getByText("Income/Expense")).toHaveClass("sr-only");
    expect(pageButton()).toHaveAttribute("aria-current", "page");
    expect(pageButton()).toHaveClass("bg-accent", "text-canvas");
  });

  it("has a tooltip in the strip", async () => {
    render(createBar({ form: "strip" }));

    await userEvent.hover(pageButton());

    expect(screen.getByRole("tooltip")).toHaveTextContent("Income/Expense");
    await userEvent.unhover(pageButton());

    await userEvent.hover(screen.getByRole("button", { name: "Accounts" }));

    expect(screen.getByRole("tooltip")).toHaveTextContent("Accounts");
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

  it("fills the whole window over the page, with buttons as wide as it is", () => {
    const { rerender } = render(createBar({ form: "overPage" }));
    const bar = screen.getByRole("navigation");
    expect(bar).toHaveClass("w-full");
    expect(bar.firstElementChild).toHaveClass("w-full");

    for (const form of ["full", "strip"] as const) {
      rerender(createBar({ form }));
      expect(bar).toHaveClass("w-56");
    }
  });

  it("is solid only over the page, so that nothing shines through behind its buttons", () => {
    const { rerender } = render(createBar({ form: "overPage" }));
    const bar = screen.getByRole("navigation");
    expect(bar).toHaveClass("glass-side-cover");

    for (const form of ["full", "strip"] as const) {
      rerender(createBar({ form }));
      expect(bar).toHaveClass("glass-side");
      expect(bar).not.toHaveClass("glass-side-cover");
    }
  });
});

describe("the top of the NavigationBar", () => {
  it("shows the Pocket name, which opens the home page", async () => {
    const onChoosePage = vi.fn();
    render(createBar({ onChoosePage }));
    const name = screen.getByRole("button", { name: /^Pocket/ });

    expect(name).toHaveTextContent("Pocket");
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    await userEvent.click(name);

    expect(onChoosePage).toHaveBeenCalledExactlyOnceWith("home");
  });

  it("says what the Pocket name does, for screen readers and in a tooltip", async () => {
    render(createBar());
    const name = screen.getByRole("button", { name: "Pocket, go to home page" });

    await userEvent.hover(name);

    expect(screen.getByRole("tooltip")).toHaveTextContent("Go to home page");
  });

  it("highlights the Pocket name softly when it is pointed at or has keyboard focus", () => {
    render(createBar());

    expect(screen.getByRole("button", { name: /^Pocket/ })).toHaveClass(
      "hover:bg-control-hover",
      "focus-visible:bg-control-hover",
    );
  });

  it("marks the Pocket name on the home page, but never fills it in", () => {
    render(createBar({ page: "home" }));

    const name = screen.getByRole("button", { name: /^Pocket/ });
    expect(name).toHaveAttribute("aria-current", "page");
    expect(name).not.toHaveClass("bg-accent");
  });

  it("does not mark the Pocket name on another page", () => {
    render(createBar({ page: "incomeExpense" }));

    expect(screen.getByRole("button", { name: /^Pocket/ })).not.toHaveAttribute("aria-current");
  });

  it("starts with the Pocket name, then the button that collapses the bar", async () => {
    const onToggle = vi.fn();
    render(createBar({ onToggle }));

    const [first, second] = screen.getAllByRole("button") as [HTMLElement, HTMLElement];
    expect(first).toHaveAccessibleName("Pocket, go to home page");
    expect(second).toHaveAccessibleName("Navigation bar");
    await userEvent.click(second);

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("reaches across the window in a narrow one, so that the button is at its upper right", () => {
    const { rerender } = render(createBar());
    const top = screen.getByRole("banner");
    expect(top).toHaveClass("w-56", "justify-between");

    for (const form of ["hidden", "overPage"] as const) {
      rerender(createBar({ form }));
      expect(top).toHaveClass("w-full", "justify-between");
      expect(top).not.toHaveClass("w-56");
    }
  });

  it.each([
    ["full", true, "Collapse navigation bar"],
    ["overPage", true, "Collapse navigation bar"],
    ["strip", false, "Expand navigation bar"],
    ["hidden", false, "Expand navigation bar"],
  ] as const)("says what the button will do when %s", async (form, isExpanded, text) => {
    render(createBar({ form }));
    const button = screen.getByRole("button", { name: "Navigation bar" });
    expect(button).toHaveAttribute("aria-expanded", String(isExpanded));

    await userEvent.hover(button);

    expect(screen.getByRole("tooltip")).toHaveTextContent(text);
    expect(button).toHaveAccessibleName("Navigation bar");
  });

  it("shows only the symbol of the Pocket name in the strip, with the same name", () => {
    const { rerender } = render(createBar({ form: "strip" }));
    const name = screen.getByRole("button", { name: "Pocket, go to home page" });
    expect(within(name).getByText("Pocket")).toHaveClass("sr-only");

    for (const form of ["full", "overPage", "hidden"] as const) {
      rerender(createBar({ form }));
      expect(within(name).getByText("Pocket")).not.toHaveClass("sr-only");
    }
  });
});
