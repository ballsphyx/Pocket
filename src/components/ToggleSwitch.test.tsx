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

    expect(track).not.toHaveClass("bg-accent");
    await userEvent.click(toggle());
    expect(track).toHaveClass("bg-accent");
  });

  it("can have an icon, which only repeats its name", () => {
    const icon = <svg data-testid="icon" />;
    render(<ToggleSwitch label="Sakura Mode" icon={icon} isOn onChange={() => {}} />);

    const withIcon = screen.getByRole("switch", { name: "Sakura Mode" });
    expect(withIcon).toBeChecked();
    expect(withIcon.firstElementChild).toContainElement(screen.getByTestId("icon"));
    expect(screen.getByTestId("icon").parentElement).toHaveAttribute("aria-hidden", "true");
  });

  it("can show only its icon, and is then the same control with the same name", async () => {
    const onChange = vi.fn();
    const props = { label: "Sakura Mode", icon: <svg />, isOn: false, onChange };
    const { container, rerender } = render(<ToggleSwitch {...props} />);
    const withLabel = screen.getByRole("switch", { name: "Sakura Mode" });
    withLabel.focus();
    expect(container.querySelector(".rounded-full")).toBeInTheDocument();

    rerender(<ToggleSwitch {...props} isIconOnly />);

    const iconOnly = screen.getByRole("switch", { name: "Sakura Mode" });
    expect(iconOnly).toBe(withLabel);
    expect(iconOnly).toHaveFocus();
    expect(iconOnly).not.toBeChecked();
    expect(screen.getByText("Sakura Mode")).toHaveClass("sr-only");
    expect(container.querySelector(".rounded-full")).not.toBeInTheDocument();
    await userEvent.click(iconOnly);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("can be described by a message elsewhere", () => {
    render(
      <>
        <p id="message">It was not saved.</p>
        <ToggleSwitch label="Sakura Mode" descriptionId="message" isOn onChange={() => {}} />
      </>,
    );

    expect(screen.getByRole("switch")).toHaveAccessibleDescription("It was not saved.");
  });
});
