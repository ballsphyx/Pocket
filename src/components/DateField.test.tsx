import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { DateField, type DateFieldHandle } from "./DateField";

function renderDateField(props: Partial<Parameters<typeof DateField>[0]> = {}) {
  const handle = createRef<DateFieldHandle>();
  render(<DateField ref={handle} label="Start date" onChange={() => {}} {...props} />);
  return {
    read: () => handle.current?.read(),
    write: (date: string) => act(() => handle.current?.write(date)),
    field: () => screen.getByLabelText<HTMLInputElement>(/^Start date/),
  };
}

/** jsdom never reports a half-filled field, which browsers do only through `badInput`. */
function fillHalf(field: HTMLInputElement) {
  Object.defineProperty(field, "validity", { value: { badInput: true } });
}

describe("DateField", () => {
  it("is a labelled date with the given value", () => {
    const { field, read } = renderDateField({ initialValue: "2026-12-01" });

    expect(field()).toHaveAttribute("type", "date");
    expect(screen.getByText("Start date")).toBeVisible();
    expect(read()).toBe("2026-12-01");
  });

  it("reads what the user filled in", async () => {
    const onChange = vi.fn();
    const { field, read } = renderDateField({ onChange });
    expect(read()).toBe("");

    await userEvent.type(field(), "2026-12-24");

    expect(read()).toBe("2026-12-24");
    expect(onChange).toHaveBeenCalled();
  });

  it("shows and announces that it is required only when it is", () => {
    const { field } = renderDateField({ required: true });

    expect(field()).toBeRequired();
    expect(screen.getByText("(required)")).toBeVisible();
  });

  it("is not marked as required otherwise", () => {
    const { field } = renderDateField();

    expect(field()).not.toBeRequired();
    expect(screen.queryByText("(required)")).not.toBeInTheDocument();
  });

  it("links its own error", () => {
    const { field } = renderDateField({ error: "Enter a start date that exists." });

    expect(field()).toBeInvalid();
    expect(field()).toHaveAccessibleDescription("Enter a start date that exists.");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a start date that exists.");
  });

  it("never reads a half-filled date as empty", () => {
    const { field, read } = renderDateField();

    fillHalf(field());

    expect(read()).toBe("incomplete");
  });

  it("replaces even a half-filled date with one that is written", () => {
    const { field, read, write } = renderDateField();
    expect(field()).toHaveAttribute("data-empty");
    fillHalf(field());

    write("2026-12-31");

    expect(read()).toBe("2026-12-31");
    expect(field()).toHaveValue("2026-12-31");
    expect(field()).not.toHaveAttribute("data-empty");
  });
});
