import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { DateTimeField, type DateTimeFieldHandle } from "./DateTimeField";

function renderDateTimeField(props: Partial<Parameters<typeof DateTimeField>[0]> = {}) {
  const handle = createRef<DateTimeFieldHandle>();
  render(
    <DateTimeField
      ref={handle}
      hint="Leave both empty to use the time of saving."
      onChange={() => {}}
      {...props}
    />,
  );
  return {
    read: () => handle.current?.read(),
    date: () => screen.getByLabelText<HTMLInputElement>("Date"),
    time: () => screen.getByLabelText<HTMLInputElement>("Time"),
    clear: screen.getByRole("button", { name: "Clear date and time" }),
  };
}

/** jsdom never reports a half-filled field, which browsers do only through `badInput`. */
function fillHalf(field: HTMLInputElement) {
  Object.defineProperty(field, "validity", { value: { badInput: true } });
}

describe("DateTimeField", () => {
  it("has a labelled date and time in one named group", () => {
    const { date, time } = renderDateTimeField();

    expect(screen.getByRole("group", { name: "Date and time" })).toContainElement(date());
    expect(screen.getByText("Date")).toBeVisible();
    expect(screen.getByText("Time")).toBeVisible();
    expect(date()).toHaveAttribute("type", "date");
    expect(time()).toHaveAttribute("type", "time");
  });

  it("starts with the given values", () => {
    const { read } = renderDateTimeField({
      initialValue: { date: "2026-12-22", time: "18:30" },
    });

    expect(read()).toEqual({ date: "2026-12-22", time: "18:30" });
  });

  it("reads empty fields as none", () => {
    expect(renderDateTimeField().read()).toEqual({ date: "", time: "" });
  });

  it("reads what the user filled in", async () => {
    const onChange = vi.fn();
    const { read, date, time } = renderDateTimeField({ onChange });

    await userEvent.type(date(), "2026-12-22");
    await userEvent.type(time(), "18:30");

    expect(read()).toEqual({ date: "2026-12-22", time: "18:30" });
    expect(onChange).toHaveBeenCalled();
  });

  it("never reads a half-filled field as empty", () => {
    const { read, date } = renderDateTimeField();

    fillHalf(date());

    expect(read()).toEqual({ date: "incomplete", time: "" });
  });

  it("clears both fields, even when they are only half filled", async () => {
    const onChange = vi.fn();
    const { read, date, time, clear } = renderDateTimeField({
      initialValue: { date: "2026-12-22", time: "18:30" },
      onChange,
    });
    fillHalf(time());

    await userEvent.click(clear);

    expect(read()).toEqual({ date: "", time: "" });
    expect(date()).toHaveValue("");
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("marks an empty field, so that its example text can be made readable", async () => {
    const { date } = renderDateTimeField({ initialValue: { date: "2026-12-22", time: "" } });
    expect(date()).not.toHaveAttribute("data-empty");

    await userEvent.clear(date());

    expect(date()).toHaveAttribute("data-empty");
  });

  it("links its error to both fields", () => {
    const { date, time } = renderDateTimeField({ error: "Enter both a date and a time." });

    for (const field of [date(), time()]) {
      expect(field).toBeInvalid();
      expect(field).toHaveAccessibleDescription(
        "Leave both empty to use the time of saving. Enter both a date and a time.",
      );
    }
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });
});
