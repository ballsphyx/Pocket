import { $, expect } from "@wdio/globals";
import { formatDateTime } from "../../src/format/date-time";
import { startWithoutEntries } from "./support/app";
import {
  button,
  chooseOption,
  entryRow,
  entryRows,
  field,
  logEntry,
} from "./support/screen";

/** A local date as the date field expects it, counted in days from today. */
function dateFromToday(days: number) {
  const day = new Date();
  day.setDate(day.getDate() + days);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

describe("Logging an entry for a past date and time", () => {
  before(startWithoutEntries);

  it("records the given date and time", async () => {
    await field("Date").setValue(dateFromToday(-1));
    await field("Time").setValue("18:30");
    await logEntry({ amount: "10", category: "Food" });

    await expect(entryRow(1)).toHaveText(
      expect.stringContaining(formatDateTime(`${dateFromToday(-1)}T18:30`)),
    );
    await expect(field("Date")).toHaveValue("");
    await expect(field("Time")).toHaveValue("");
  });

  it("lists entries by when they happened, not by when they were saved", async () => {
    await logEntry({ amount: "20", category: "Food" });
    await expect(entryRows()).toBeElementsArrayOfSize(2);
    await field("Date").setValue(dateFromToday(-2));
    await field("Time").setValue("08:00");
    await logEntry({ amount: "30", category: "Food" });

    await expect(entryRows()).toBeElementsArrayOfSize(3);
    await expect(entryRow(1)).toHaveText(/₱20\.00/);
    await expect(entryRow(2)).toHaveText(/₱10\.00/);
    await expect(entryRow(3)).toHaveText(/₱30\.00/);
  });

  it("rejects a future date and keeps the values", async () => {
    await field("Amount").setValue("40");
    await chooseOption("Category", "Food");
    await field("Date").setValue(dateFromToday(1));
    await field("Time").setValue("00:00");

    await button("Save expense").click();

    await expect($("p=The date and time cannot be in the future.")).toBeDisplayed();
    await expect(field("Date")).toBeFocused();
    await expect(field("Date")).toHaveValue(dateFromToday(1));
    await expect(field("Amount")).toHaveValue("40");
    await expect(entryRows()).toBeElementsArrayOfSize(3);
  });

  it("asks for both when only the date is given", async () => {
    await button("Clear date and time").click();
    await field("Date").setValue(dateFromToday(-1));

    await button("Save expense").click();

    await expect($("p*=both a date and a time")).toBeDisplayed();
  });

  it("uses the time of saving once both are cleared", async () => {
    await button("Clear date and time").click();

    await button("Save expense").click();

    await expect(entryRows()).toBeElementsArrayOfSize(4);
    await expect(entryRow(1)).toHaveText(/₱40\.00/);
  });
});
