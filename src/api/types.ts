/** The shapes shared with Rust, described in contracts/tauri-commands.md. */

export type EntryType = "income" | "expense";

export interface EntryInput {
  entryType: EntryType;
  /** As shown in the form, without ₱, such as "2,000.50". */
  amount: string;
  /** A category key, or null for none. */
  category: string | null;
  note: string;
  /** `YYYY-MM-DD`, or "" for none. */
  date: string;
  /** `HH:MM`, or "" for none. */
  time: string;
}

export interface Entry {
  id: number;
  entryType: EntryType;
  amountCentavos: number;
  category: string;
  note: string | null;
  /** Local time as `YYYY-MM-DDTHH:MM`. */
  occurredAt: string;
}

export interface Overview {
  /** Newest first. */
  entries: Entry[];
  hasMore: boolean;
  /** The last 10 that were added, last added first, whatever their date and time. */
  recentlyAdded: Entry[];
  /** Covers every entry, not only those listed. */
  balanceCentavos: number;
}

export interface CategoryOption {
  key: string;
  label: string;
}

export type Categories = Record<EntryType, CategoryOption[]>;

export type Field = "amount" | "category" | "note" | "dateTime";

export interface FieldError {
  field: Field;
  message: string;
}

export type CommandError =
  | { kind: "validation"; fields: FieldError[] }
  | { kind: "notFound"; message: string }
  | { kind: "storage"; message: string };

export type CommandResult<Value> =
  | { ok: true; value: Value }
  | { ok: false; error: CommandError };
