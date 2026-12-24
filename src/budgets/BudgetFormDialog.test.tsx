import { clearMocks } from "@tauri-apps/api/mocks";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import { mockCommands } from "../api/mock-commands";
import { DECEMBER, EMPTY_OVERVIEW, pressEscape } from "../test-helpers";
import { BudgetFormDialog } from "./BudgetFormDialog";

beforeEach(() => mockCommands());
afterEach(clearMocks);

function renderDialog(props: Partial<Parameters<typeof BudgetFormDialog>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <BudgetFormDialog
      categories={categories}
      presets={EMPTY_OVERVIEW.budgetPresets}
      onSave={async () => null}
      onClose={onClose}
      fallbackFocus={createRef()}
      {...props}
    />,
  );
  return { onClose };
}

function form(name: string) {
  return within(screen.getByRole("dialog", { name }));
}

function discardQuestion() {
  return screen.queryByRole("dialog", { name: "Discard your changes?" });
}

describe("BudgetFormDialog for a new budget", () => {
  const newForm = () => form("New budget");
  const chooseRange = (name: string) =>
    userEvent.selectOptions(newForm().getByRole("combobox", { name: "Date range" }), name);

  it("starts on the name", () => {
    renderDialog();

    expect(newForm().getByRole("textbox", { name: "Name" })).toHaveFocus();
  });

  it.each([
    ["the name", () => userEvent.type(newForm().getByRole("textbox", { name: "Name" }), "D")],
    [
      "the expected income",
      () => userEvent.type(newForm().getByRole("textbox", { name: "Expected income" }), "5"),
    ],
    ["the dates", () => chooseRange("1 week")],
    [
      "a category",
      () =>
        userEvent.selectOptions(newForm().getByRole("combobox", { name: "Category" }), "Food"),
    ],
    [
      "a planned amount",
      () => userEvent.type(newForm().getByRole("textbox", { name: "Amount" }), "5"),
    ],
    [
      "another planned expense",
      () => userEvent.click(newForm().getByRole("button", { name: "Add category" })),
    ],
  ])("asks before losing %s", async (_, change) => {
    const { onClose } = renderDialog();
    await change();

    pressEscape();

    expect(discardQuestion()).toHaveTextContent("The new budget will not be saved.");
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes at once when nothing was entered, or everything was changed back", async () => {
    const { onClose } = renderDialog();
    await userEvent.type(newForm().getByRole("textbox", { name: "Name" }), "D{Backspace}");
    await chooseRange("1 week");
    await chooseRange("1 month");
    await userEvent.click(newForm().getByRole("button", { name: "Add category" }));
    await userEvent.click(newForm().getByRole("button", { name: "Remove planned expense 1" }));

    await userEvent.click(newForm().getByRole("button", { name: "Cancel" }));

    expect(discardQuestion()).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe.each([
  ["Edit budget", false, "The budget will stay as it was before you opened it."],
  ["New budget", true, "The new budget will not be saved."],
])("BudgetFormDialog as %s for a saved budget", (title, isCopy, discardText) => {
  it("closes at once when nothing was changed", async () => {
    const { onClose } = renderDialog({ budget: DECEMBER, isCopy });
    expect(form(title).getByRole("textbox", { name: "Name" })).toHaveFocus();

    await userEvent.click(form(title).getByRole("button", { name: "Cancel" }));

    expect(discardQuestion()).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("asks before losing a change", async () => {
    const { onClose } = renderDialog({ budget: DECEMBER, isCopy });
    await userEvent.click(form(title).getByRole("button", { name: "Remove Food" }));

    pressEscape();

    expect(discardQuestion()).toHaveTextContent(discardText);
    expect(onClose).not.toHaveBeenCalled();
  });
});
