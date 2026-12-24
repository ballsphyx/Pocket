import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SelectField } from "./SelectField";

const options = [
  { key: "food", label: "Food" },
  { key: "transport", label: "Transport" },
];

function renderSelectField(props: Partial<Parameters<typeof SelectField>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <SelectField
      label="Category"
      placeholder="Choose a category"
      options={options}
      value={null}
      onChange={onChange}
      {...props}
    />,
  );
  return { onChange };
}

describe("SelectField", () => {
  it("offers every option in order, after a placeholder", () => {
    renderSelectField();

    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Choose a category",
      "Food",
      "Transport",
    ]);
    expect(screen.getByRole("combobox", { name: "Category" })).toHaveDisplayValue(
      "Choose a category",
    );
  });

  it("offers only the options without a placeholder", () => {
    renderSelectField({ placeholder: undefined, value: "food" });

    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Food",
      "Transport",
    ]);
  });

  it("reports the key of the chosen option", async () => {
    const { onChange } = renderSelectField();

    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Category" }),
      "Transport",
    );

    expect(onChange).toHaveBeenCalledExactlyOnceWith("transport");
  });

  it("shows the current value", () => {
    renderSelectField({ value: "food" });

    expect(screen.getByRole("combobox", { name: "Category" })).toHaveDisplayValue("Food");
  });

  it("links its error message and marks itself as invalid", () => {
    renderSelectField({ error: "Choose a category." });

    const field = screen.getByRole("combobox", { name: "Category" });
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription("Choose a category.");
  });

  it("shows and announces that it is required", () => {
    renderSelectField({ required: true });

    expect(screen.getByText("(required)")).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Category" })).toBeRequired();
  });

  it("can be disabled", () => {
    renderSelectField({ disabled: true });

    expect(screen.getByRole("combobox", { name: "Category" })).toBeDisabled();
  });

  it("ends with … when the chosen text is too long for the closed field", () => {
    renderSelectField({ value: "food" });

    expect(screen.getByRole("combobox", { name: "Category" })).toHaveClass("truncate");
  });

  it("can be reached with the keyboard", async () => {
    renderSelectField();

    await userEvent.tab();

    expect(screen.getByRole("combobox", { name: "Category" })).toHaveFocus();
  });
});
