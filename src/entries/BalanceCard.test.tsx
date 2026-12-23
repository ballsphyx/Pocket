import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BalanceCard } from "./BalanceCard";

describe("BalanceCard", () => {
  it.each([
    ["zero", 0, "₱0.00"],
    ["positive", 198_750, "₱1,987.50"],
    ["negative, with a minus sign", -3_000, "-₱30.00"],
  ])("shows a balance that is %s", (_, balanceCentavos, expected) => {
    render(<BalanceCard balanceCentavos={balanceCentavos} />);

    const card = screen.getByRole("region", { name: "Total Balance" });
    expect(card).toHaveTextContent("Total Balance");
    expect(screen.getByText(expected)).toBeVisible();
  });

  it("is labelled, without a heading", () => {
    render(<BalanceCard balanceCentavos={0} />);

    expect(screen.getByText("Total Balance")).toBeVisible();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });
});
