import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Entry } from "../api/types";
import { NotifiedAmount } from "./NotifiedAmount";

const entry: Entry = {
  id: 1,
  entryType: "expense",
  amountCentavos: 1_250,
  category: "food",
  note: null,
  occurredAt: "2026-12-23T18:30",
};

describe("NotifiedAmount", () => {
  it("shows an expense in red, and says that it is one", () => {
    render(<NotifiedAmount entry={entry} />);

    expect(screen.getByText("Expense")).toBeVisible();
    expect(screen.getByText("₱12.50")).toHaveClass("text-danger");
  });

  it("shows income in green, and says that it is income", () => {
    render(<NotifiedAmount entry={{ ...entry, entryType: "income" }} />);

    expect(screen.getByText("Income")).toBeVisible();
    expect(screen.getByText("₱12.50")).toHaveClass("text-income");
  });
});
