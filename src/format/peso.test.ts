import { describe, expect, it } from "vitest";
import { formatAmount, formatPesos } from "./peso";

describe("formatPesos", () => {
  it.each([
    [0, "₱0.00"],
    [1, "₱0.01"],
    [50, "₱0.50"],
    [1250, "₱12.50"],
    [100_000, "₱1,000.00"],
    [198_750, "₱1,987.50"],
    [99_999_999_999, "₱999,999,999.99"],
    [-3000, "-₱30.00"],
    [-1, "-₱0.01"],
    [-123_456_789, "-₱1,234,567.89"],
  ])("shows %i centavos as %s", (centavos, expected) => {
    expect(formatPesos(centavos)).toBe(expected);
  });

  it("stays exact for the largest supported balance", () => {
    expect(formatPesos(1_100_000_000_000_000)).toBe("₱11,000,000,000,000.00");
    expect(formatPesos(-1_100_000_000_000_001)).toBe("-₱11,000,000,000,000.01");
  });
});

describe("formatAmount", () => {
  it.each([
    [1, "0.01"],
    [1250, "12.50"],
    [99_999_999_999, "999,999,999.99"],
  ])("shows %i centavos as %s", (centavos, expected) => {
    expect(formatAmount(centavos)).toBe(expected);
  });
});
