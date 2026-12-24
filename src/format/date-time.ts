import type { DateRange } from "../api/types";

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
  const [hour, minute] = time.split(":");

  const hourOnClock = Number(hour) % 12 || 12;
  const period = Number(hour) < 12 ? "AM" : "PM";
  return `${formatDate(date)}, ${hourOnClock}:${minute} ${period}`;
}

/** The date of this computer, as `YYYY-MM-DD`. */
export function formatToday(): string {
  const today = new Date();
  const parts = [today.getFullYear(), today.getMonth() + 1, today.getDate()];
  return parts.map((part) => String(part).padStart(2, "0")).join("-");
}

/** Shows a `YYYY-MM-DD` as, for example, Dec 23, 2026. */
export function formatDate(date: string): string {
  return `${formatDay(date)}, ${readYear(date)}`;
}

/** Shows the year only once when it is the same, such as Dec 1 – Dec 31, 2026, and one day only once. */
export function formatDateRange({ startDate, endDate }: DateRange): string {
  if (startDate === endDate) {
    return formatDate(startDate);
  }
  const start = readYear(startDate) === readYear(endDate) ? formatDay : formatDate;
  return `${start(startDate)} – ${formatDate(endDate)}`;
}

function formatDay(date: string): string {
  const [, month, day] = date.split("-");
  return `${MONTHS[Number(month) - 1]} ${Number(day)}`;
}

function readYear(date: string): string {
  return date.split("-")[0] ?? "";
}
