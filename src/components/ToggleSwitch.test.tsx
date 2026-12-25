import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ToggleSwitch } from "./ToggleSwitch";

function StatefulSwitch() {
  const [isOn, setIsOn] = useState(false);
  return <ToggleSwitch label="Scheduled payments" isOn={isOn} onChange={setIsOn} />;
}

const toggle = () => screen.getByRole("switch", { name: "Scheduled payments" });

describe("ToggleSwitch", () => {
  it("says whether it is on, and asks for the other", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ToggleSwitch label="Scheduled payments" isOn={false} onChange={onChange} />,
    );
    expect(toggle()).not.toBeChecked();
    await userEvent.click(toggle());
    expect(onChange).toHaveBeenLastCalledWith(true);

    rerender(<ToggleSwitch label="Scheduled payments" isOn onChange={onChange} />);
    expect(toggle()).toBeChecked();
    await userEvent.click(toggle());
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("can be used with only the keyboard, and keeps focus", async () => {
    render(<StatefulSwitch />);

    await userEvent.tab();
    await userEvent.keyboard(" ");
    expect(toggle()).toBeChecked();
    await userEvent.keyboard("{Enter}");
    expect(toggle()).not.toBeChecked();
    expect(toggle()).toHaveFocus();
  });

  it("is solid white only when it is on, like every selected option", async () => {
    const { container } = render(<StatefulSwitch />);
    const track = container.querySelector('[aria-hidden="true"]');

    expect(track).not.toHaveClass("bg-ink");
    await userEvent.click(toggle());
    expect(track).toHaveClass("bg-ink");
  });
});
