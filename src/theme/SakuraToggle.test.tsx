import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { Theme } from "../api/types";
import { SakuraToggle } from "./SakuraToggle";

function StatefulToggle() {
  const [theme, setTheme] = useState<Theme>("standard");
  return <SakuraToggle theme={theme} onSwitchTheme={setTheme} />;
}

const toggle = () => screen.getByRole("switch", { name: "Sakura Mode" });
const blossom = () => toggle().querySelector("svg");

describe("SakuraToggle", () => {
  it("turns Sakura Mode on and off with the mouse and the keyboard, and keeps focus", async () => {
    render(<StatefulToggle />);
    expect(toggle()).not.toBeChecked();

    await userEvent.click(toggle());
    expect(toggle()).toBeChecked();
    await userEvent.keyboard(" ");
    expect(toggle()).not.toBeChecked();
    await userEvent.keyboard("{Enter}");
    expect(toggle()).toBeChecked();
    expect(toggle()).toHaveFocus();
  });

  it("shows whether it is on by more than color, and never looks like the open page", async () => {
    render(<StatefulToggle />);
    expect(toggle()).toHaveTextContent("Sakura Mode");
    expect(blossom()).toHaveClass("fill-none");

    await userEvent.click(toggle());

    expect(blossom()).toHaveClass("fill-current");
    expect(blossom()).not.toHaveClass("fill-none");
    expect(toggle()).not.toHaveClass("bg-accent");
  });

  it("shows only the blossom in the strip, with the same name and a tooltip", async () => {
    render(<SakuraToggle theme="standard" onSwitchTheme={() => {}} isIconOnly />);
    expect(toggle()).not.toBeChecked();
    expect(screen.getByText("Sakura Mode")).toHaveClass("sr-only");

    await userEvent.hover(toggle());
    expect(screen.getByRole("tooltip")).toHaveTextContent(/^Sakura Mode$/);
    await userEvent.unhover(toggle());
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await userEvent.tab();
    expect(toggle()).toHaveFocus();
  });

  it("has no tooltip beside its label", async () => {
    render(<SakuraToggle theme="standard" onSwitchTheme={() => {}} />);

    await userEvent.hover(toggle());

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
