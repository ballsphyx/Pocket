import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Account } from "../api/types";
import { GCASH, WALLET } from "../test-helpers";
import { AccountCards } from "./AccountCards";

function createAccounts(count: number): Account[] {
  return Array.from({ length: count }, (_, index) => ({
    ...WALLET,
    id: index + 1,
    name: `Account ${index + 1}`,
  }));
}

function renderCards(accounts: Account[]) {
  const onSeeMore = vi.fn();
  render(<AccountCards accounts={accounts} onSeeMore={onSeeMore} />);
  return {
    onSeeMore,
    cards: within(screen.getByRole("list", { name: "Accounts" })).getAllByRole("listitem"),
  };
}

describe("AccountCards", () => {
  it("shows the name, type with its icon, and balance of each account", () => {
    const { cards } = renderCards([WALLET, GCASH]);

    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent(/Wallet.*Cash.*₱200\.00/);
    expect(cards[1]).toHaveTextContent(/GCash.*E-wallet.*₱900\.00/);
    for (const card of cards) {
      expect(card.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("shows only the first 4, in the given order, and leads to the rest", async () => {
    const { cards, onSeeMore } = renderCards(createAccounts(5));

    expect(cards).toHaveLength(4);
    expect(cards.map((card) => card.querySelector("p")?.textContent)).toEqual([
      "Account 1",
      "Account 2",
      "Account 3",
      "Account 4",
    ]);
    await userEvent.click(screen.getByRole("button", { name: "See more" }));

    expect(onSeeMore).toHaveBeenCalledOnce();
  });

  it.each([
    { count: 1, areFullWidth: [true] },
    { count: 2, areFullWidth: [true, true] },
    { count: 3, areFullWidth: [false, false, true] },
    { count: 4, areFullWidth: [false, false, false, false] },
    { count: 5, areFullWidth: [false, false, false, false] },
  ])("fills at most 2 rows without a gap with $count", ({ count, areFullWidth }) => {
    const { cards } = renderCards(createAccounts(count));

    expect(cards.map((card) => card.classList.contains("col-span-2"))).toEqual(areFullWidth);
  });

  it("does not offer more when all 4 are shown, and nothing else to do", () => {
    renderCards(createAccounts(4));

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps See more quiet, so that it is not a main action", () => {
    renderCards(createAccounts(5));

    expect(screen.getByRole("button", { name: "See more" })).not.toHaveClass("bg-ink");
  });

  it("shows a negative balance in red, with a minus sign", () => {
    renderCards([{ ...WALLET, balanceCentavos: -3_000 }]);

    expect(screen.getByText("-₱30.00")).toHaveClass("text-danger");
  });

  it("shortens a long name to one line only for the eye, and never a balance", () => {
    const name = "Pinakanakakapagpabagabag".repeat(2);
    renderCards([{ ...WALLET, name, balanceCentavos: 1_100_000_000_000_000 }]);

    expect(screen.getByText(name)).toHaveClass("truncate");
    const balance = screen.getByText("₱11,000,000,000,000.00");
    expect(balance).toHaveClass("break-all");
    expect(balance).not.toHaveClass("truncate");
  });
});
