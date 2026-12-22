import { $, expect } from "@wdio/globals";
import { restartApp, startWithoutEntries } from "./support/app";
import {
  chooseOption,
  confirmation,
  dialog,
  dialogField,
  entryRow,
  entryRows,
  field,
  logEntry,
  pressEscape,
  totalBalance,
} from "./support/screen";

describe("Correcting an entry", () => {
  before(async () => {
    await startWithoutEntries();
    await logEntry({ type: "Income", amount: "225", category: "Salary" });
    await logEntry({ amount: "125", category: "Food", note: "Lunch" });
    await expect(totalBalance()).toHaveText(/₱100\.00/);
  });

  it("opens an entry with its current values, and closes at once when nothing changed", async () => {
    await entryRow(1).$("button=Edit").click();

    await expect(dialog("Edit entry")).toBeDisplayed();
    await expect(dialogField("Amount")).toHaveValue("125.00");
    await expect(dialogField("Category")).toHaveValue("food");
    await expect(dialogField("Note")).toHaveValue("Lunch");
    await expect(dialogField("Date")).not.toHaveValue("");

    await pressEscape();

    await expect(dialog("Edit entry")).not.toBeExisting();
    await expect(entryRow(1).$("button=Edit")).toBeFocused();
  });

  it("asks before discarding changes, and then leaves the entry unchanged", async () => {
    await entryRow(1).$("button=Edit").click();
    await dialogField("Amount").setValue("999");
    await dialog("Edit entry").$("button=Cancel").click();
    await expect(dialog("Discard your changes?")).toBeDisplayed();

    await dialog("Discard your changes?").$("button=Keep editing").click();
    await expect(dialog("Discard your changes?")).not.toBeExisting();
    await expect(dialogField("Amount")).toHaveValue("999");

    await pressEscape();
    await dialog("Discard your changes?").$("button=Discard changes").click();

    await expect(dialog("Edit entry")).not.toBeExisting();
    await expect(entryRow(1).$("button=Edit")).toBeFocused();
    await expect(entryRow(1)).toHaveText(/₱125\.00/);
    await expect(totalBalance()).toHaveText(/₱100\.00/);
  });

  it("keeps asking however often Escape is pressed", async () => {
    await entryRow(1).$("button=Edit").click();
    await dialogField("Amount").setValue("999");

    for (let press = 0; press < 3; press += 1) {
      await pressEscape();
      await expect(dialog("Discard your changes?").$("button=Keep editing")).toBeFocused();
      await pressEscape();
      await expect(dialog("Discard your changes?")).not.toBeExisting();
      await expect(dialogField("Amount")).toBeFocused();
    }

    await pressEscape();
    await dialog("Discard your changes?").$("button=Discard changes").click();
    await expect(dialog("Edit entry")).not.toBeExisting();
  });

  it("rejects invalid values and leaves the entry unchanged", async () => {
    await entryRow(1).$("button=Edit").click();
    await dialogField("Amount").setValue("0");
    await dialog("Edit entry").$("button=Save changes").click();

    await expect(dialog("Edit entry").$('[role="alert"]')).toHaveText(/more than zero/);
    await expect(dialogField("Amount")).toBeFocused();
    await expect(totalBalance()).toHaveText(/₱100\.00/);
  });

  it("saves a corrected amount and leaves the new-entry form as it was", async () => {
    await pressEscape();
    await dialog("Discard your changes?").$("button=Discard changes").click();
    await field("Amount").setValue("77");
    await entryRow(1).$("button=Edit").click();
    await dialogField("Amount").setValue("12.50");
    await dialog("Edit entry").$("button=Save changes").click();

    await expect(dialog("Edit entry")).not.toBeExisting();
    await expect(confirmation()).toHaveText("Expense of ₱12.50 updated.");
    await expect(entryRow(1)).toHaveText(/₱12\.50/);
    await expect(totalBalance()).toHaveText(/₱212\.50/);
    await expect(field("Amount")).toHaveValue("77");
  });

  it("changes the type together with the category", async () => {
    await entryRow(1).$("button=Edit").click();
    await dialog("Edit entry").$("label=Income").click();
    await expect(dialogField("Category")).toHaveValue("");
    await chooseOption("Category", "Gifts", dialogField);
    await dialog("Edit entry").$("button=Save changes").click();

    await expect(entryRow(1)).toHaveText(/Gifts.*Income.*₱12\.50/s);
    await expect(totalBalance()).toHaveText(/₱237\.50/);
  });

  it("still shows the corrections after a restart", async () => {
    await restartApp();

    await expect(entryRow(1)).toHaveText(/Gifts.*Income.*₱12\.50.*Lunch/s);
    await expect(totalBalance()).toHaveText(/₱237\.50/);
  });

  it("keeps an entry when deleting it is cancelled", async () => {
    await entryRow(1).$("button=Delete").click();
    await expect(dialog("Delete this entry?")).toHaveText(/Income of ₱12\.50.*Gifts/s);

    await dialog("Delete this entry?").$("button=Keep entry").click();

    await expect(dialog("Delete this entry?")).not.toBeExisting();
    await expect(entryRows()).toBeElementsArrayOfSize(2);
    await expect(entryRow(1).$("button=Delete")).toBeFocused();
  });

  it("deletes an entry for good after the user confirms", async () => {
    await entryRow(1).$("button=Delete").click();
    await dialog("Delete this entry?").$("button=Delete entry").click();

    await expect(confirmation()).toHaveText("Income of ₱12.50 deleted.");
    await expect($('section[aria-label="Entries"]')).toBeFocused();
    await expect(entryRows()).toBeElementsArrayOfSize(1);
    await expect(totalBalance()).toHaveText(/₱225\.00/);

    await restartApp();
    await expect(entryRows()).toBeElementsArrayOfSize(1);
    await expect(totalBalance()).toHaveText(/₱225\.00/);
  });
});
