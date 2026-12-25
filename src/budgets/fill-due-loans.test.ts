import { describe, expect, it } from "vitest";
import type { DueLoan } from "../api/types";
import {
  addEmptyRow,
  changeRow,
  fillDueLoans,
  type PlannedRows,
  removeRow,
  startRows,
} from "./fill-due-loans";

const EMPTY = { category: null, amount: "" };
const FOOD = { category: "food", amount: "5" };

function due(id: number, dueCentavos = 150_000): DueLoan {
  return { category: `loan-${id}`, label: `Lender ${id}`, dueCentavos };
}

function list({ rows }: PlannedRows) {
  return rows.map(({ category, amount }) => `${category ?? "none"} ${amount}`.trim());
}

/** The ID of the row with this category. */
function idOf({ rows }: PlannedRows, category: string | null): number {
  const row = rows.find((candidate) => candidate.category === category);
  if (!row) {
    throw new Error(`There is no row for ${category}`);
  }
  return row.id;
}

function listOrders<Item>(items: Item[]): Item[][] {
  return items.length === 0
    ? [[]]
    : items.flatMap((item, index) =>
        listOrders(items.toSpliced(index, 1)).map((others) => [item, ...others]),
      );
}

describe("fillDueLoans", () => {
  it("adds loans after the other rows, with exactly what is due", () => {
    const rows = fillDueLoans(startRows([EMPTY]), [due(1), due(2, 123_456_789_012)]);

    expect(list(rows)).toEqual(["none", "loan-1 1,500.00", "loan-2 1,234,567,890.12"]);
    expect(new Set(rows.rows.map(({ id }) => id)).size).toBe(3);
  });

  it("replaces only the rows that it filled in, and keeps those of the same loans on screen", () => {
    const before = fillDueLoans(startRows([FOOD]), [due(1), due(2)]);

    const after = fillDueLoans(before, [due(2, 100), due(3)]);

    expect(list(after)).toEqual(["food 5", "loan-2 1.00", "loan-3 1,500.00"]);
    expect(idOf(after, "loan-2")).toBe(idOf(before, "loan-2"));
    expect(idOf(after, "loan-3")).not.toBe(idOf(before, "loan-1"));
  });

  it("gives the same rows for the same loans again", () => {
    const month = [due(1), due(2)];
    const start = fillDueLoans(startRows([EMPTY]), month);

    expect(list(fillDueLoans(fillDueLoans(start, [due(2)]), month))).toEqual(list(start));
    expect(fillDueLoans(start, month).rows).toEqual(start.rows);
  });

  it("always leaves a row, which goes away again when the user did not use it", () => {
    const filled = fillDueLoans(startRows([]), [due(1)]);
    expect(list(filled)).toEqual(["loan-1 1,500.00"]);

    const empty = fillDueLoans(filled, []);
    expect(list(empty)).toEqual(["none"]);
    expect(list(fillDueLoans(empty, [due(1)]))).toEqual(["loan-1 1,500.00"]);

    const used = changeRow(empty, idOf(empty, null), { amount: "7" });
    expect(list(fillDueLoans(used, [due(1)]))).toEqual(["none 7", "loan-1 1,500.00"]);
  });

  it("keeps a changed amount, also when the loan is no longer due", () => {
    const start = fillDueLoans(startRows([EMPTY]), [due(1)]);
    const changed = changeRow(start, idOf(start, "loan-1"), { amount: "2" });

    expect(list(fillDueLoans(changed, []))).toEqual(["none", "loan-1 2"]);
    expect(list(fillDueLoans(changed, [due(1, 900)]))).toEqual(["none", "loan-1 2"]);
  });

  it("does not bring back a loan that was removed or replaced", () => {
    const start = fillDueLoans(startRows([EMPTY]), [due(1), due(2)]);
    const removed = removeRow(start, idOf(start, "loan-1"));
    const replaced = changeRow(removed, idOf(removed, "loan-2"), { category: "food" });

    expect(list(replaced)).toEqual(["none", "food 1,500.00"]);
    expect(list(fillDueLoans(replaced, [due(1), due(2), due(3)]))).toEqual([
      "none",
      "food 1,500.00",
      "loan-3 1,500.00",
    ]);
  });

  it("does not add a loan that the user chose, and keeps their amount", () => {
    const start = startRows([FOOD]);
    const added = addEmptyRow(start);
    const chosen = changeRow(added, idOf(added, null), { category: "loan-1", amount: "3" });

    expect(list(fillDueLoans(chosen, [due(1), due(2)]))).toEqual([
      "food 5",
      "loan-1 3",
      "loan-2 1,500.00",
    ]);
  });

  it("follows the dates in the same way whatever the user changes first", () => {
    const start = fillDueLoans(startRows([FOOD]), [due(1), due(2)]);
    const changes: ((rows: PlannedRows) => PlannedRows)[] = [
      (rows) => changeRow(rows, idOf(start, "loan-1"), { amount: "2" }),
      (rows) => removeRow(rows, idOf(start, "loan-2")),
      (rows) => {
        const added = addEmptyRow(rows);
        return changeRow(added, idOf(added, null), { category: "loan-3", amount: "3" });
      },
      (rows) => fillDueLoans(rows, [due(1, 800), due(2, 800), due(4)]),
    ];

    const orders = listOrders(changes);
    expect(orders).toHaveLength(24);
    for (const order of orders) {
      const changed = order.reduce((rows, change) => change(rows), start);
      const last = fillDueLoans(changed, [due(1), due(2), due(3), due(4, 900)]);
      expect(list(last).toSorted()).toEqual(["food 5", "loan-1 2", "loan-3 3", "loan-4 9.00"]);
      expect(new Set(last.rows.map(({ id }) => id)).size).toBe(4);
    }
  });
});
