import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDate, formatDateRange, formatDateTime, formatToday } from "./date-time";

describe("formatDateTime", () => {
  it.each([
    ["2026-12-23T18:30", "Dec 23, 2026, 6:30 PM"],
    ["2026-01-05T09:05", "Jan 5, 2026, 9:05 AM"],
    ["2026-06-10T00:00", "Jun 10, 2026, 12:00 AM"],
    ["2026-06-10T12:00", "Jun 10, 2026, 12:00 PM"],
    ["2026-06-10T23:59", "Jun 10, 2026, 11:59 PM"],
    ["1900-01-01T00:01", "Jan 1, 1900, 12:01 AM"],
  ])("shows %s as %s", (occurredAt, expected) => {
    expect(formatDateTime(occurredAt)).toBe(expected);
  });
});

describe("formatToday", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["2026-01-05T00:00:00", "2026-01-05"],
    ["2026-12-24T23:59:59", "2026-12-24"],
  ])("is the date of this computer at %s", (now, today) => {
    vi.setSystemTime(new Date(now));

    expect(formatToday()).toBe(today);
  });
});

describe("formatDate", () => {
  it.each([
    ["2026-12-24", "Dec 24, 2026"],
    ["1900-01-01", "Jan 1, 1900"],
    ["9999-12-31", "Dec 31, 9999"],
  ])("shows %s as %s", (date, expected) => {
    expect(formatDate(date)).toBe(expected);
  });
});

describe("formatDateRange", () => {
  it.each([
    ["within a year", "2026-12-01", "2026-12-31", "Dec 1 – Dec 31, 2026"],
    ["across two years", "2026-12-24", "2027-01-05", "Dec 24, 2026 – Jan 5, 2027"],
    ["of one day", "2026-12-24", "2026-12-24", "Dec 24, 2026"],
  ])("shows a range %s", (_, startDate, endDate, expected) => {
    expect(formatDateRange({ startDate, endDate })).toBe(expected);
  });
});
