import { describe, expect, it } from "vitest";
import { formatDateTime } from "./date-time";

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
