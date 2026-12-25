import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { Mode } from "../api/types";
import { ModeToggle } from "./ModeToggle";

function StatefulToggle({ isIconOnly = false }) {
  const [mode, setMode] = useState<Mode>("dark");
  return <ModeToggle mode={mode} onSwitchMode={setMode} isIconOnly={isIconOnly} />;
}

const toggle = () => screen.getByRole("button", { name: /^(Dark|Light) Mode$/ });
const track = () => toggle().querySelector(".rounded-full");
const shape = () => toggle().querySelector("path")?.getAttribute("d");

describe("ModeToggle", () => {
  it("names the mode that is on, by mouse and keyboard, and keeps focus", async () => {
    render(<StatefulToggle />);
    expect(toggle()).toHaveTextContent(/^Dark Mode$/);

    await userEvent.click(toggle());
    expect(toggle()).toHaveTextContent(/^Light Mode$/);
    await userEvent.keyboard(" ");
    expect(toggle()).toHaveTextContent(/^Dark Mode$/);
    await userEvent.keyboard("{Enter}");
    expect(toggle()).toHaveTextContent(/^Light Mode$/);
    expect(toggle()).toHaveFocus();
  });

  it("never seems to be off, and never looks like the open page", async () => {
    render(<StatefulToggle />);
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(toggle()).not.toHaveAttribute("aria-pressed");
    expect(track()).toHaveClass("bg-accent");
    expect(track()).not.toHaveClass("justify-end");
    const moon = shape();

    await userEvent.click(toggle());

    expect(track()).toHaveClass("bg-accent", "justify-end");
    expect(shape()).not.toBe(moon);
    expect(toggle()).not.toHaveClass("bg-accent");
  });

  it("tells screen readers what a press does, and the new mode once after it", async () => {
    const { container } = render(<StatefulToggle />);
    const announcement = container.querySelector('[aria-live="polite"]');
    expect(toggle()).toHaveAccessibleDescription("This mode is on. Switches to Light Mode.");
    expect(announcement).toBeEmptyDOMElement();

    await userEvent.click(toggle());

    expect(toggle()).toHaveAccessibleDescription("This mode is on. Switches to Dark Mode.");
    expect(announcement).toHaveTextContent(/^Light Mode is on$/);
    await userEvent.click(toggle());
    expect(announcement).toHaveTextContent(/^Dark Mode is on$/);
  });

  it("shows only the icon in the strip, with a tooltip that changes with the mode", async () => {
    render(<StatefulToggle isIconOnly />);
    expect(screen.getByText("Dark Mode")).toHaveClass("sr-only");
    expect(track()).not.toBeInTheDocument();
    const moon = shape();

    await userEvent.hover(toggle());
    expect(screen.getByRole("tooltip")).toHaveTextContent(/^Dark Mode$/);
    await userEvent.click(toggle());

    expect(screen.getByRole("tooltip")).toHaveTextContent(/^Light Mode$/);
    expect(shape()).not.toBe(moon);
  });

  it("has no tooltip beside its text", async () => {
    render(<StatefulToggle />);

    await userEvent.hover(toggle());

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
