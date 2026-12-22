import { groupThousands } from "./peso";

/** Digits, optionally followed by a decimal point and up to two decimals. */
const AMOUNT = /^\d+(\.\d{0,2})?$/;
const PASTED_AMOUNT = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;

export interface TypedText {
  text: string;
  /** How many characters come before the typing position. */
  position: number;
}

/**
 * Drops the commas and ₱ the user typed and adds commas where they belong. The typing position stays
 * beside the same digit. Text that is not an amount gets no commas.
 */
export function formatTypedAmount({ text, position }: TypedText): TypedText {
  const amount = removeSeparators(text);
  const charactersBefore = removeSeparators(text.slice(0, position)).length;
  if (!isAmount(amount)) {
    return { text: amount, position: charactersBefore };
  }

  const [pesos = "", decimals] = amount.split(".");
  const formatted = groupThousands(pesos) + (decimals === undefined ? "" : `.${decimals}`);
  let newPosition = 0;
  while (removeSeparators(formatted.slice(0, newPosition)).length < charactersBefore) {
    newPosition += 1;
  }
  return { text: formatted, position: newPosition };
}

/** Reads a pasted amount, or returns null if it is anything else. */
export function readPastedAmount(text: string): string | null {
  const amount = text.trim().replace(/^₱/, "").trim();
  return PASTED_AMOUNT.test(amount) ? amount : null;
}

/** Whether the text is an amount once its commas and ₱ are ignored. */
export function isTypedAmount(text: string): boolean {
  return isAmount(removeSeparators(text));
}

function isAmount(text: string): boolean {
  return AMOUNT.test(text);
}

function removeSeparators(text: string): string {
  return text.replace(/[,₱]/g, "");
}
