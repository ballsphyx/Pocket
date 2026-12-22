const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/**
 * Shows an entry's `YYYY-MM-DDTHH:MM` as, for example, Dec 23, 2026, 6:30 PM.
 *
 * It reads the text directly instead of using `Date`, because `Date` can move a time that daylight
 * saving skipped, and the recorded time must never change.
 */
export function formatDateTime(occurredAt: string): string {
  const [date = "", time = ""] = occurredAt.split("T");
  const [year, month, day] = date.split("-");
  const [hour, minute] = time.split(":");

  const hourOnClock = Number(hour) % 12 || 12;
  const period = Number(hour) < 12 ? "AM" : "PM";
  return `${MONTHS[Number(month) - 1]} ${Number(day)}, ${year}, ${hourOnClock}:${minute} ${period}`;
}
