import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { TextField } from "./TextField";

function EditableTextField(props: { multiline?: boolean }) {
  const [value, setValue] = useState("");
  return <TextField label="Note" value={value} onChange={setValue} {...props} />;
}

describe("TextField", () => {
  it("has a visible label", () => {
    render(<TextField label="Note" value="" onChange={() => {}} />);

    expect(screen.getByText("Note")).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Note" })).toBeVisible();
  });

  it("links its error message and marks itself as invalid", () => {
    render(
      <TextField label="Note" value="" onChange={() => {}} error="Shorten the note." />,
    );

    const field = screen.getByRole("textbox", { name: "Note" });
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription("Shorten the note.");
    expect(screen.getByRole("alert")).toHaveTextContent("Shorten the note.");
  });

  it("is valid and has no description without an error", () => {
    render(<TextField label="Note" value="" onChange={() => {}} />);

    const field = screen.getByRole("textbox", { name: "Note" });
    expect(field).toBeValid();
    expect(field).not.toHaveAccessibleDescription();
  });

  it("describes itself with its hint as well as its error", () => {
    render(
      <TextField
        label="Date"
        value=""
        onChange={() => {}}
        hint="Such as 2026-12-23"
        error="Enter a real date."
      />,
    );

    expect(screen.getByRole("textbox", { name: "Date" })).toHaveAccessibleDescription(
      "Such as 2026-12-23 Enter a real date.",
    );
  });

  it("shows and announces that it is required", () => {
    render(<TextField label="Amount" value="" onChange={() => {}} required />);

    expect(screen.getByText("(required)")).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Amount" })).toBeRequired();
  });

  it("can be disabled", () => {
    render(<TextField label="Note" value="" onChange={() => {}} disabled />);

    expect(screen.getByRole("textbox", { name: "Note" })).toBeDisabled();
  });

  it("can be reached and filled with the keyboard", async () => {
    render(<EditableTextField />);

    await userEvent.tab();
    await userEvent.keyboard("Lunch");

    expect(screen.getByRole("textbox", { name: "Note" })).toHaveValue("Lunch");
  });

  it("can ask for a number keyboard", () => {
    const { rerender } = render(<TextField label="Total" value="" onChange={() => {}} isNumber />);
    expect(screen.getByRole("textbox", { name: "Total" })).toHaveAttribute("inputmode", "numeric");

    rerender(<TextField label="Total" value="" onChange={() => {}} />);
    expect(screen.getByRole("textbox", { name: "Total" })).not.toHaveAttribute("inputmode");
  });

  it("can also be described by a text elsewhere", () => {
    render(
      <>
        <TextField
          label="Total"
          value=""
          onChange={() => {}}
          hint="A number."
          descriptionId="amounts"
        />
        <p id="amounts">₱1.00 each</p>
      </>,
    );

    expect(screen.getByRole("textbox", { name: "Total" })).toHaveAccessibleDescription(
      "A number. ₱1.00 each",
    );
  });

  it("accepts line breaks when it has several lines", async () => {
    render(<EditableTextField multiline />);

    await userEvent.type(screen.getByRole("textbox", { name: "Note" }), "Rice{Enter}Fish");

    expect(screen.getByRole("textbox", { name: "Note" })).toHaveValue("Rice\nFish");
  });
});
