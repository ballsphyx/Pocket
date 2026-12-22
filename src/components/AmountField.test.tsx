import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { AmountField } from "./AmountField";

function EditableAmountField({ initialValue }: { initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string>();
  return (
    <AmountField
      label="Amount"
      value={value}
      onChange={(newValue) => {
        setValue(newValue);
        setError(undefined);
      }}
      onPasteRefused={setError}
      error={error}
    />
  );
}

function renderAmountField(initialValue = "") {
  render(<EditableAmountField initialValue={initialValue} />);
  return screen.getByRole<HTMLInputElement>("textbox", { name: "Amount" });
}

/** Presses keys with the typing position after the given number of characters. */
async function pressAt(field: HTMLInputElement, position: number, keys: string) {
  await userEvent.type(field, keys, {
    initialSelectionStart: position,
    initialSelectionEnd: position,
  });
}

describe("AmountField", () => {
  it("shows a peso symbol that is not part of the value", () => {
    const field = renderAmountField("12.50");

    expect(screen.getByText("₱")).toBeVisible();
    expect(field).toHaveValue("12.50");
  });

  it.each([
    ["2000", "2,000"],
    ["2000.5", "2,000.5"],
    ["999", "999"],
    ["1234567.89", "1,234,567.89"],
    ["12.", "12."],
  ])("adds commas while typing %s", async (keys, expected) => {
    const field = renderAmountField();

    await userEvent.type(field, keys);

    expect(field).toHaveValue(expected);
  });

  it.each([
    ["1,2,3,4", "1,234"],
    ["₱1234", "1,234"],
    [",", ""],
  ])("ignores the commas and ₱ typed in %s", async (keys, expected) => {
    const field = renderAmountField();

    await userEvent.type(field, keys);

    expect(field).toHaveValue(expected);
  });

  it.each(["12a", "-5000", "1000.555", "1000x", "1.2.3"])(
    "leaves the invalid text %s visible without commas",
    async (keys) => {
      const field = renderAmountField();

      await userEvent.type(field, keys);

      expect(field).toHaveValue(keys);
    },
  );

  it("adds the commas again once invalid text is corrected", async () => {
    const field = renderAmountField();

    await userEvent.type(field, "1000x{Backspace}");

    expect(field).toHaveValue("1,000");
  });

  describe("keeps the typing position beside the same digit", () => {
    it.each([
      ["typing in the middle", "1,234,567", 3, "9", "12,934,567", 4],
      ["typing at the start", "234", 0, "1", "1,234", 1],
      ["typing just before a comma", "1,234", 1, "9", "19,234", 2],
      ["typing just after a comma", "1,234", 2, "9", "19,234", 2],
      ["typing after the decimal point", "1,234.5", 7, "6", "1,234.56", 8],
      ["deleting in the middle", "1,234,567", 4, "{Backspace}", "124,567", 2],
      ["deleting backwards across a comma", "1,234", 2, "{Backspace}", "234", 0],
      ["deleting forwards across a comma", "1,234", 1, "{Delete}", "134", 1],
      ["deleting so that a comma goes away", "1,234", 5, "{Backspace}", "123", 3],
      ["an ignored comma", "1,234", 3, ",", "1,234", 3],
      ["an ignored ₱", "1,234", 0, "₱", "1,234", 0],
    ])("when %s", async (_, value, position, keys, expected, expectedPosition) => {
      const field = renderAmountField(value);

      await pressAt(field, position, keys);

      expect(field).toHaveValue(expected);
      expect(field.selectionStart).toBe(expectedPosition);
      expect(field.selectionEnd).toBe(expectedPosition);
    });

    it("when several digits are replaced", async () => {
      const field = renderAmountField("1,234,567");

      await userEvent.type(field, "9", { initialSelectionStart: 2, initialSelectionEnd: 5 });

      expect(field).toHaveValue("19,567");
      expect(field.selectionStart).toBe(2);
    });
  });

  describe("pasting", () => {
    async function pasteInto(field: HTMLInputElement, text: string) {
      await userEvent.click(field);
      await userEvent.paste(text);
    }

    it.each([
      ["1234", "1,234"],
      ["1,234.50", "1,234.50"],
      ["  1234.5\n", "1,234.5"],
      ["₱2,000", "2,000"],
      [" ₱ 12.50 ", "12.50"],
    ])("accepts %j", async (text, expected) => {
      const field = renderAmountField();

      await pasteInto(field, text);

      expect(field).toHaveValue(expected);
      expect(field.selectionStart).toBe(expected.length);
      expect(field).toBeValid();
    });

    it.each(["20,00", "1.234,50", "abc", "12.505", "-5", "1 000", "$5", "5₱", "", "₱"])(
      "refuses %j, keeps the value, and says why",
      async (text) => {
        const field = renderAmountField("75");

        await pasteInto(field, text);

        expect(field).toHaveValue("75");
        expect(field).toHaveAccessibleDescription(
          "That could not be pasted. Copy only an amount, such as 1,250.50.",
        );
      },
    );

    it("inserts at the typing position", async () => {
      const field = renderAmountField("1,234");
      await userEvent.click(field);
      field.setSelectionRange(3, 3);

      await userEvent.paste("99");

      expect(field).toHaveValue("129,934");
      expect(field.selectionStart).toBe(5);
    });

    it("replaces the selected text", async () => {
      const field = renderAmountField("abc");
      await userEvent.click(field);
      field.setSelectionRange(0, 3);

      await userEvent.paste("5000");

      expect(field).toHaveValue("5,000");
    });

    it("refuses an amount that would make the value invalid", async () => {
      const field = renderAmountField("3.25");

      await pasteInto(field, "12.50");

      expect(field).toHaveValue("3.25");
      expect(field).toBeInvalid();
    });
  });
});
