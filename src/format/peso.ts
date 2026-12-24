/** Shows whole centavos as pesos, such as ₱1,987.50 or -₱30.00. */
export function formatPesos(centavos: number): string {
  const sign = centavos < 0 ? "-" : "";
  return `${sign}₱${formatAmount(Math.abs(centavos))}`;
}

/** Shows by how much a balance changed, always with a sign, such as +₱150.00 or -₱150.00. */
export function formatDifference(centavos: number): string {
  return `${centavos > 0 ? "+" : ""}${formatPesos(centavos)}`;
}

/** Shows whole centavos without ₱, as in the field for an amount, such as 1,987.50 or -30.00. */
export function formatAmount(centavos: number): string {
  const sign = centavos < 0 ? "-" : "";
  const digits = String(Math.abs(centavos)).padStart(3, "0");
  return `${sign}${groupThousands(digits.slice(0, -2))}.${digits.slice(-2)}`;
}

/** Puts a comma between every three digits of a whole number. */
export function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+$)/g, ",");
}
