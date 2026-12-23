import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AppHeader } from "./AppHeader";

function renderHeader(props: Partial<Parameters<typeof AppHeader>[0]> = {}) {
  render(
    <AppHeader
      page="incomeExpense"
      isBarExpanded
      onToggleBar={() => {}}
      onChoosePage={() => {}}
      {...props}
    />,
  );
}

describe("AppHeader", () => {
  it("shows the Pocket name, which opens the home page", async () => {
    const onChoosePage = vi.fn();
    renderHeader({ onChoosePage });
    const name = screen.getByRole("button", { name: /^Pocket/ });

    expect(name).toHaveTextContent("Pocket");
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    await userEvent.click(name);

    expect(onChoosePage).toHaveBeenCalledExactlyOnceWith("home");
  });

  it("says what the Pocket name does, for screen readers and in a tooltip", async () => {
    renderHeader();
    const name = screen.getByRole("button", { name: "Pocket, go to home page" });

    await userEvent.hover(name);

    expect(screen.getByRole("tooltip")).toHaveTextContent("Go to home page");
  });

  it("highlights the Pocket name softly when it is pointed at or has keyboard focus", () => {
    renderHeader();

    expect(screen.getByRole("button", { name: /^Pocket/ })).toHaveClass(
      "hover:bg-control-hover",
      "focus-visible:bg-control-hover",
    );
  });

  it("marks the Pocket name on the home page, but never fills it in", () => {
    renderHeader({ page: "home" });

    const name = screen.getByRole("button", { name: /^Pocket/ });
    expect(name).toHaveAttribute("aria-current", "page");
    expect(name).not.toHaveClass("bg-ink");
  });

  it("does not mark the Pocket name on another page", () => {
    renderHeader({ page: "incomeExpense" });

    expect(screen.getByRole("button", { name: /^Pocket/ })).not.toHaveAttribute("aria-current");
  });

  it("starts with the button for the navigation bar", async () => {
    const onToggleBar = vi.fn();
    renderHeader({ onToggleBar });

    const [first] = screen.getAllByRole("button") as [HTMLElement];
    expect(first).toHaveAccessibleName("Navigation bar");
    await userEvent.click(first);

    expect(onToggleBar).toHaveBeenCalledOnce();
  });

  it.each([
    [true, "Collapse navigation bar"],
    [false, "Expand navigation bar"],
  ])("says what the button will do when expanded is %s", async (isBarExpanded, text) => {
    renderHeader({ isBarExpanded });
    const button = screen.getByRole("button", { name: "Navigation bar" });
    expect(button).toHaveAttribute("aria-expanded", String(isBarExpanded));

    await userEvent.hover(button);

    expect(screen.getByRole("tooltip")).toHaveTextContent(text);
    expect(button).toHaveAccessibleName("Navigation bar");
  });
});
