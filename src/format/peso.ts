/** Shows whole centavos as pesos, such as ₱1,987.50 or -₱30.00. */
export function formatPesos(centavos: number): string {
  const sign = centavos < 0 ? "-" : "";
  return `${sign}₱${formatAmount(Math.abs(centavos))}`;
}

/** Shows whole centavos without a sign or ₱, as in the amount field, such as 1,987.50. */
export function formatAmount(centavos: number): string {
  const digits = String(centavos).padStart(3, "0");
  return `${groupThousands(digits.slice(0, -2))}.${digits.slice(-2)}`;
}

/** Puts a comma between every three digits of a whole number. */
export function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+$)/g, ",");
}
