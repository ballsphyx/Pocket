import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ToggleRow } from "./ToggleRow";

const track = (container: HTMLElement) => container.querySelector(".rounded-full");

describe("ToggleRow", () => {
  it("is a button with its text and an icon that only repeats it", async () => {
    const onPress = vi.fn();
    const { container } = render(
      <ToggleRow text="Dark Mode" icon={<svg />} isSolid knobSide="left" onPress={onPress} />,
    );

    const row = screen.getByRole("button", { name: "Dark Mode" });
    expect(container.querySelector("svg")?.parentElement).toHaveAttribute("aria-hidden", "true");
    expect(track(container)).toHaveAttribute("aria-hidden", "true");
    await userEvent.click(row);
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{Enter}");
    expect(onPress).toHaveBeenCalledTimes(3);
    expect(row).toHaveFocus();
  });

  it("is a switch when it is on or off", () => {
    const props = { text: "Sakura Mode", isSolid: false, knobSide: "left", onPress: () => {} } as const;
    const { rerender } = render(<ToggleRow {...props} isOn={false} />);
    expect(screen.getByRole("switch", { name: "Sakura Mode" })).not.toBeChecked();

    rerender(<ToggleRow {...props} isOn />);
    expect(screen.getByRole("switch", { name: "Sakura Mode" })).toBeChecked();
  });

  it("can be solid or outlined, with its knob at either end", () => {
    const show = (isSolid: boolean, knobSide: "left" | "right") => (
      <ToggleRow text="Mode" isSolid={isSolid} knobSide={knobSide} onPress={() => {}} />
    );
    const { container, rerender } = render(show(true, "left"));
    expect(track(container)).toHaveClass("bg-accent");
    expect(track(container)).not.toHaveClass("justify-end");

    rerender(show(true, "right"));
    expect(track(container)).toHaveClass("bg-accent", "justify-end");

    rerender(show(false, "left"));
    expect(track(container)).toHaveClass("bg-field", "border-outline");
    expect(track(container)).not.toHaveClass("bg-accent");
  });

  it("can show only its icon, and keeps its name", () => {
    const { container } = render(
      <ToggleRow text="Dark Mode" icon={<svg />} isIconOnly isSolid knobSide="left" onPress={() => {}} />,
    );

    expect(screen.getByRole("button", { name: "Dark Mode" })).toBeInTheDocument();
    expect(screen.getByText("Dark Mode")).toHaveClass("sr-only");
    expect(track(container)).not.toBeInTheDocument();
  });
});
