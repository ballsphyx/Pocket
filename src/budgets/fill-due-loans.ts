import type { DueLoan, PlannedExpenseInput } from "../api/types";
import { formatAmount } from "../format/peso";

/** One planned expense in the form for a budget. */
export interface PlannedRow extends PlannedExpenseInput {
  /** Only tells the rows on screen apart. */
  id: number;
  /** Whether it is there because of the dates, and the user has not changed it. */
  followsDates: boolean;
}

export interface PlannedRows {
  rows: PlannedRow[];
  nextId: number;
  /** What the user removed or replaced, which does not come back by itself. */
  refused: string[];
}

const EMPTY_PLANNED_EXPENSE: PlannedExpenseInput = { category: null, amount: "" };

/** Rows that stay whatever the dates are. */
export function startRows(planned: PlannedExpenseInput[]): PlannedRows {
  return {
    rows: planned.map((values, id) => ({ ...values, id, followsDates: false })),
    nextId: planned.length,
    refused: [],
  };
}

/** Replaces the rows that follow the dates with the loans that are due now. There is always at least one row. */
export function fillDueLoans(current: PlannedRows, dueLoans: DueLoan[]): PlannedRows {
  const kept = current.rows.filter((row) => !row.followsDates);
  let { nextId } = current;

  function fillIn(values: PlannedExpenseInput): PlannedRow {
    // The same row, so that it does not appear again on screen
    const shown = current.rows.find((row) => row.followsDates && row.category === values.category);
    const id = shown?.id ?? nextId++;
    return { ...values, id, followsDates: true };
  }

  const filledIn = dueLoans
    .filter(
      ({ category }) =>
        !current.refused.includes(category) && kept.every((row) => row.category !== category),
    )
    .map(({ category, dueCentavos }) => fillIn({ category, amount: formatAmount(dueCentavos) }));
  const rows = [...kept, ...filledIn];
  return {
    ...current,
    rows: rows.length > 0 ? rows : [fillIn(EMPTY_PLANNED_EXPENSE)],
    nextId,
  };
}

export function addEmptyRow({ rows, nextId, refused }: PlannedRows): PlannedRows {
  return {
    rows: [...rows, { ...EMPTY_PLANNED_EXPENSE, id: nextId, followsDates: false }],
    nextId: nextId + 1,
    refused,
  };
}

/** Changes what the user changed. From then on, the row is theirs. */
export function changeRow(
  current: PlannedRows,
  id: number,
  changes: Partial<PlannedExpenseInput>,
): PlannedRows {
  const old = current.rows.find((row) => row.id === id);
  const isReplaced = "category" in changes && changes.category !== old?.category;
  return {
    ...(isReplaced ? refuse(current, old) : current),
    rows: current.rows.map((row) =>
      row.id === id ? { ...row, ...changes, followsDates: false } : row,
    ),
  };
}

export function removeRow(current: PlannedRows, id: number): PlannedRows {
  return {
    ...refuse(
      current,
      current.rows.find((row) => row.id === id),
    ),
    rows: current.rows.filter((row) => row.id !== id),
  };
}

/** What the form sends to Rust. */
export function readRows({ rows }: PlannedRows): PlannedExpenseInput[] {
  return rows.map(({ category, amount }) => ({ category, amount }));
}

function refuse(current: PlannedRows, row: PlannedRow | undefined): PlannedRows {
  return row === undefined || row.category === null
    ? current
    : { ...current, refused: [...current.refused, row.category] };
}
