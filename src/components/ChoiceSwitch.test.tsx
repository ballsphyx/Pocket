import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChoiceSwitch } from "./ChoiceSwitch";

const CHOICES = [
  { key: "cash", label: "Cash" },
  { key: "bank", label: "Bank" },
] as const;

function renderSwitch(props: Partial<Parameters<typeof ChoiceSwitch<"cash" | "bank">>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <ChoiceSwitch label="Type" choices={CHOICES} value="cash" onChange={onChange} {...props} />,
  );
  return { onChange, group: screen.getByRole("radiogroup", { name: "Type" }) };
}

describe("ChoiceSwitch", () => {
  it("is a named group of choices in the given order", () => {
    const { group } = renderSwitch();

    const choices = within(group).getAllByRole("radio");
    expect(choices).toHaveLength(2);
    expect(choices[0]).toHaveAccessibleName("Cash");
    expect(choices[1]).toHaveAccessibleName("Bank");
  });

  it("marks the chosen one, in solid white", () => {
    renderSwitch({ value: "bank" });

    expect(screen.getByRole("radio", { name: "Bank" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Cash" })).not.toBeChecked();
    expect(screen.getByText("Bank")).toHaveClass("has-checked:bg-accent", "has-checked:text-canvas");
  });

  it("can start with nothing chosen", () => {
    renderSwitch({ value: null });

    for (const choice of screen.getAllByRole("radio")) {
      expect(choice).not.toBeChecked();
    }
  });

  it("reports what is chosen", async () => {
    const { onChange } = renderSwitch();

    await userEvent.click(screen.getByRole("radio", { name: "Bank" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("bank");
  });

  it("shows and announces that it is required", () => {
    const { group } = renderSwitch({ required: true });

    expect(screen.getByText("(required)")).toBeVisible();
    expect(group).toBeRequired();
  });

  it("links its error and marks itself as invalid", () => {
    const { group } = renderSwitch({ value: null, error: "Choose a type." });

    expect(group).toBeInvalid();
    expect(group).toHaveAccessibleDescription("Choose a type.");
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a type.");
  });

  it("is valid without an error", () => {
    expect(renderSwitch().group).toBeValid();
  });

  it("can have a choice that cannot be used, and says why", async () => {
    const { onChange, group } = renderSwitch({
      choices: [CHOICES[0], { ...CHOICES[1], isDisabled: true }],
      hint: "You need more money for a bank.",
    });

    const bank = screen.getByRole("radio", { name: "Bank" });
    expect(bank).toBeDisabled();
    expect(group).toHaveAccessibleDescription("You need more money for a bank.");
    await userEvent.click(bank);

    expect(onChange).not.toHaveBeenCalled();
  });
});
