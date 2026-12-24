import { clearMocks } from "@tauri-apps/api/mocks";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import { mockCommands } from "../api/mock-commands";
import type { BudgetInput, BudgetPreview, CommandError, FieldError } from "../api/types";
import { DECEMBER, EMPTY_OVERVIEW } from "../test-helpers";
import { BudgetForm } from "./BudgetForm";

const NEW_INPUT: BudgetInput = {
  name: "",
  startDate: "2026-12-24",
  endDate: "2027-01-23",
  expectedIncome: "",
  plannedExpenses: [{ category: null, amount: "" }],
};

const previewBudget = vi.fn<(args: Record<string, unknown>) => unknown>();

function answerPreview(preview: Partial<BudgetPreview>) {
  previewBudget.mockReturnValue({
    dayCount: 31,
    plannedCentavos: 0,
    leftToPlanCentavos: null,
    ...preview,
  });
}

beforeEach(() => {
  previewBudget.mockReset();
  answerPreview({});
  mockCommands({ preview_budget: previewBudget });
});
afterEach(clearMocks);

function renderForm(props: Partial<Parameters<typeof BudgetForm>[0]> = {}) {
  const onSave = vi.fn(async (_: BudgetInput): Promise<CommandError | null> => null);
  render(
    <BudgetForm
      categories={categories}
      presets={EMPTY_OVERVIEW.budgetPresets}
      onSave={onSave}
      {...props}
    />,
  );
  return { onSave };
}

/** Refuses what is saved because of these fields. */
function refuseWith(...fields: FieldError[]) {
  return async (): Promise<CommandError> => ({ kind: "validation", fields });
}

const nameField = () => screen.getByRole("textbox", { name: "Name" });
const incomeField = () => screen.getByRole("textbox", { name: "Expected income" });
const startDate = () => screen.getByLabelText<HTMLInputElement>(/^Start date/);
const endDate = () => screen.getByLabelText<HTMLInputElement>(/^End date/);
const dateRange = () => screen.getByRole("combobox", { name: "Date range" });
const chooseRange = (name: string) => userEvent.selectOptions(dateRange(), name);
const row = (number: number) =>
  within(screen.getByRole("group", { name: `Planned expense ${number}` }));
const category = (number: number) => row(number).getByRole("combobox", { name: "Category" });
const amount = (number: number) => row(number).getByRole("textbox", { name: "Amount" });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const save = () => press("Save budget");
const allRows = () => screen.getAllByRole("group", { name: /^Planned expense \d/ });

function expectNoDateFields() {
  expect(screen.queryByLabelText(/^(Start|End) date/)).not.toBeInTheDocument();
}

function lastPreviewInput() {
  return previewBudget.mock.lastCall?.[0].input;
}

describe("BudgetForm", () => {
  it("starts with a month from today, one empty planned expense, and nothing else", async () => {
    const { onSave } = renderForm();

    expect(nameField()).toHaveValue("");
    expect(incomeField()).toHaveValue("");
    expect(dateRange()).toHaveDisplayValue("1 month");
    expectNoDateFields();
    expect(allRows()).toHaveLength(1);
    expect(category(1)).toHaveValue("");
    expect(amount(1)).toHaveValue("");
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith(NEW_INPUT);
  });

  it("says that the expected income does not change any balance", () => {
    renderForm();

    expect(incomeField()).toHaveAccessibleDescription(
      "What you can spend in this budget. It does not change your balances.",
    );
  });

  it("marks everything as required", () => {
    renderForm();

    for (const field of [nameField(), dateRange(), incomeField(), category(1), amount(1)]) {
      expect(field).toBeRequired();
    }
  });

  describe("the dates", () => {
    it("can be chosen from a list, with the user's own last", () => {
      renderForm();

      const options = within(dateRange()).getAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "1 week",
        "Half a month",
        "1 month",
        "1 year",
        "Custom range",
      ]);
    });

    it.each([
      ["1 week", "2026-12-24", "2026-12-30", "Dec 24 – Dec 30, 2026"],
      ["Half a month", "2026-12-24", "2027-01-07", "Dec 24, 2026 – Jan 7, 2027"],
      ["1 month", "2026-12-24", "2027-01-23", "Dec 24, 2026 – Jan 23, 2027"],
      ["1 year", "2026-12-24", "2027-12-23", "Dec 24, 2026 – Dec 23, 2027"],
    ])("are those of %s, and are shown without fields", async (name, start, end, text) => {
      const { onSave } = renderForm();
      await chooseRange("Custom range");
      await userEvent.clear(startDate());
      answerPreview({ dayCount: 9 });

      await chooseRange(name);

      expect(dateRange()).toHaveDisplayValue(name);
      expect(dateRange()).toHaveFocus();
      expectNoDateFields();
      expect(await screen.findByText(`${text} · 9 days`)).toBeVisible();
      expect(lastPreviewInput()).toMatchObject({ startDate: start, endDate: end });
      await save();
      expect(onSave.mock.lastCall?.[0]).toMatchObject({ startDate: start, endDate: end });
    });

    it("have fields for a custom range, which start with the dates chosen before", async () => {
      renderForm();
      await chooseRange("1 week");

      await chooseRange("Custom range");

      expect(dateRange()).toHaveFocus();
      expect(startDate()).toHaveValue("2026-12-24");
      expect(endDate()).toHaveValue("2026-12-30");
      expect(startDate()).toBeRequired();
      expect(endDate()).toBeRequired();
      expect(screen.queryByText(/Dec 24/)).not.toBeInTheDocument();
    });

    it("keep their fields when they become those of a preset", async () => {
      const { onSave } = renderForm();
      await chooseRange("Custom range");

      await userEvent.clear(endDate());
      await userEvent.type(endDate(), "2026-12-30");

      expect(dateRange()).toHaveDisplayValue("Custom range");
      expect(endDate()).toHaveValue("2026-12-30");
      await save();
      expect(onSave.mock.lastCall?.[0]).toMatchObject({
        startDate: "2026-12-24",
        endDate: "2026-12-30",
      });
    });

    it("show and announce the number of days between them", async () => {
      renderForm();
      await chooseRange("Custom range");

      const days = await screen.findByText("31 days");
      expect(days.closest("[aria-live]")).toHaveAttribute("aria-live", "polite");
      answerPreview({ dayCount: 1 });
      await userEvent.type(nameField(), "D");
      expect(await screen.findByText("1 day")).toBeVisible();
      answerPreview({ dayCount: null });
      await userEvent.type(nameField(), "e");
      await vi.waitFor(() => expect(screen.queryByText(/\d days?$/)).not.toBeInTheDocument());
    });
  });

  describe("the totals", () => {
    const totals = () => screen.getByRole("group", { name: /^Planned expenses/ });

    it.each([
      [1_200_000, "₱12,000.00 left to plan"],
      [0, "Everything is planned"],
      [-100_000, "₱1,000.00 more than your expected income"],
    ])("say what %i centavos left mean, in the normal color", async (leftToPlanCentavos, text) => {
      answerPreview({ plannedCentavos: 800_000, leftToPlanCentavos });
      renderForm();

      expect(await screen.findByText(text)).toBeVisible();
      expect(screen.getByText("Planned: ₱8,000.00")).toBeVisible();
      expect(totals()).toHaveAccessibleDescription(`Planned: ₱8,000.00 ${text}`);
      expect(screen.getByText(text).closest(".text-danger, [aria-live]")).toBeNull();
    });

    it("show only what is planned without a valid expected income", async () => {
      renderForm();

      expect(await screen.findByText("Planned: ₱0.00")).toBeVisible();
      expect(totals()).toHaveAccessibleDescription("Planned: ₱0.00");
    });

    it("ask for the values that the form shows after every change", async () => {
      renderForm();

      await userEvent.type(incomeField(), "20000");
      await userEvent.selectOptions(category(1), "Food");
      await userEvent.type(amount(1), "6000");

      expect(lastPreviewInput()).toEqual({
        ...NEW_INPUT,
        expectedIncome: "20,000",
        plannedExpenses: [{ category: "food", amount: "6,000" }],
      });
    });

    it("ignore an answer that arrives after a newer one", async () => {
      const older = Promise.withResolvers();
      previewBudget.mockReturnValueOnce(older.promise);
      renderForm();
      answerPreview({ plannedCentavos: 500 });
      await userEvent.type(amount(1), "5");
      expect(await screen.findByText("Planned: ₱5.00")).toBeVisible();

      await act(async () =>
        older.resolve({ dayCount: 31, plannedCentavos: 900, leftToPlanCentavos: null }),
      );

      expect(screen.getByText("Planned: ₱5.00")).toBeVisible();
    });
  });

  describe("planned expenses", () => {
    it("are added with focus on the new category", async () => {
      renderForm();

      await press("Add category");

      expect(allRows()).toHaveLength(2);
      expect(category(2)).toHaveFocus();
    });

    it("can only be removed when there is more than one", async () => {
      renderForm();
      expect(screen.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
      await press("Add category");
      await userEvent.selectOptions(category(1), "Food");

      expect(row(1).getByRole("button", { name: "Remove Food" })).toBeVisible();
      expect(row(2).getByRole("button", { name: "Remove planned expense 2" })).toBeVisible();
    });

    it("move focus to the one before, or to the new first one, when one is removed", async () => {
      const { onSave } = renderForm();
      for (const [index, label] of ["Food", "Transport", "Housing"].entries()) {
        if (index > 0) {
          await press("Add category");
        }
        await userEvent.selectOptions(category(index + 1), label);
      }

      await press("Remove Housing");
      expect(category(2)).toHaveFocus();
      expect(category(2)).toHaveValue("transport");

      await press("Remove Food");
      expect(category(1)).toHaveFocus();
      expect(category(1)).toHaveValue("transport");
      await save();
      expect(onSave.mock.lastCall?.[0].plannedExpenses).toEqual([
        { category: "transport", amount: "" },
      ]);
    });

    it("have a tooltip that says what the icon does", async () => {
      renderForm();
      await press("Add category");

      await userEvent.hover(row(1).getByRole("button", { name: "Remove planned expense 1" }));

      expect(screen.getByRole("tooltip")).toHaveTextContent("Remove");
    });

    it("offer no category that another one has", async () => {
      renderForm();
      await userEvent.selectOptions(category(1), "Food");

      await press("Add category");

      const options = (number: number) =>
        within(category(number))
          .getAllByRole("option")
          .map((option) => option.textContent);
      expect(options(1)).toContain("Food");
      expect(options(2)).not.toContain("Food");
      expect(options(2)).toHaveLength(categories.expense.length);
    });

    it("can be added until there is one for each category", async () => {
      renderForm();

      for (let count = 2; count <= categories.expense.length; count += 1) {
        await press("Add category");
      }

      expect(allRows()).toHaveLength(9);
      expect(screen.queryByRole("button", { name: "Add category" })).not.toBeInTheDocument();
      await press("Remove planned expense 9");
      expect(screen.getByRole("button", { name: "Add category" })).toBeVisible();
    });
  });

  describe("messages", () => {
    it("are beside their own field and row, with focus on the first one", async () => {
      renderForm({
        onSave: refuseWith(
          { field: "startDate", message: "Enter a start date that exists." },
          { field: "endDate", message: "Enter an end date that exists." },
          { field: "expectedIncome", message: "Enter an income." },
          { field: "plannedAmount", index: 0, message: "Enter an amount." },
          { field: "plannedCategory", index: 1, message: "Choose a category." },
        ),
      });
      await chooseRange("Custom range");
      await press("Add category");

      await save();

      expect(startDate()).toHaveFocus();
      expect(startDate()).toHaveAccessibleDescription("Enter a start date that exists.");
      expect(endDate()).toHaveAccessibleDescription("Enter an end date that exists.");
      expect(incomeField()).toHaveAccessibleDescription(/Enter an income\.$/);
      expect(amount(1)).toHaveAccessibleDescription("Enter an amount.");
      expect(category(1)).toHaveAttribute("aria-invalid", "false");
      expect(category(2)).toHaveAccessibleDescription("Choose a category.");
      expect(amount(2)).toHaveAttribute("aria-invalid", "false");
      expect(nameField()).toHaveAttribute("aria-invalid", "false");
    });

    it("go away when their field changes", async () => {
      renderForm({
        onSave: refuseWith(
          { field: "name", message: "Enter a name." },
          { field: "expectedIncome", message: "Enter an income." },
          { field: "plannedCategory", index: 0, message: "Choose a category." },
          { field: "plannedAmount", index: 0, message: "Enter an amount." },
        ),
      });
      await save();
      expect(nameField()).toHaveFocus();

      await userEvent.type(nameField(), "D");
      expect(nameField()).toHaveAttribute("aria-invalid", "false");
      expect(incomeField()).toHaveAttribute("aria-invalid", "true");
      await userEvent.type(incomeField(), "5");
      expect(incomeField()).toHaveAttribute("aria-invalid", "false");
      await userEvent.selectOptions(category(1), "Food");
      expect(category(1)).toHaveAttribute("aria-invalid", "false");
      expect(amount(1)).toHaveAttribute("aria-invalid", "true");
      await userEvent.type(amount(1), "5");
      expect(amount(1)).toHaveAttribute("aria-invalid", "false");
    });

    it.each([
      ["the start date changes", () => userEvent.clear(startDate())],
      ["the end date changes", () => userEvent.clear(endDate())],
      [
        "a preset is chosen",
        async () => {
          await chooseRange("1 year");
          await chooseRange("Custom range");
        },
      ],
    ])("about dates in the wrong order go away when %s", async (_, change) => {
      renderForm({
        onSave: refuseWith({
          field: "endDate",
          message: "The end date cannot be before the start date.",
        }),
      });
      await chooseRange("Custom range");
      await userEvent.clear(startDate());
      await userEvent.type(startDate(), "2027-02-15");
      await save();
      expect(endDate()).toHaveAttribute("aria-invalid", "true");

      await change();

      expect(endDate()).toHaveAttribute("aria-invalid", "false");
    });

    it("about a missing end date stay when only the start date changes", async () => {
      renderForm({
        onSave: refuseWith({ field: "endDate", message: "Enter an end date that exists." }),
      });
      await chooseRange("Custom range");
      await userEvent.clear(endDate());
      await save();

      await userEvent.clear(startDate());

      expect(endDate()).toHaveAttribute("aria-invalid", "true");
    });

    it.each([
      ["added", () => press("Add category")],
      ["removed", () => press("Remove planned expense 1")],
    ])("in the rows go away when one is %s", async (_, change) => {
      renderForm({
        onSave: refuseWith(
          { field: "name", message: "Enter a name." },
          { field: "plannedCategory", index: 1, message: "Choose a category." },
        ),
      });
      await press("Add category");
      await save();
      expect(category(2)).toHaveAttribute("aria-invalid", "true");

      await change();

      for (const control of screen.getAllByRole("combobox")) {
        expect(control).toHaveAttribute("aria-invalid", "false");
      }
      expect(nameField()).toHaveAttribute("aria-invalid", "true");
    });

    it("explain text that could not be pasted, beside the right amount", async () => {
      renderForm();
      await press("Add category");

      await userEvent.click(amount(2));
      await userEvent.paste("five");

      expect(amount(2)).toHaveAccessibleDescription(/could not be pasted/);
      expect(amount(1)).toHaveAttribute("aria-invalid", "false");
      await userEvent.click(incomeField());
      await userEvent.paste("five");
      expect(incomeField()).toHaveAccessibleDescription(/could not be pasted/);
    });
  });

  it("sends a half-filled date as one, even when that was not noticed", async () => {
    const { onSave } = renderForm();
    await chooseRange("Custom range");
    Object.defineProperty(endDate(), "validity", { value: { badInput: true } });

    await save();

    expect(onSave.mock.lastCall?.[0].endDate).toBe("incomplete");
  });

  it("saves only once when the button is pressed repeatedly", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const onSave = vi.fn(() => promise);
    renderForm({ onSave });

    await save();
    await save();

    expect(onSave).toHaveBeenCalledOnce();
    await act(async () => resolve(null));
  });

  it("keeps every value and says so when saving fails", async () => {
    renderForm({ onSave: async () => ({ kind: "storage", message: "Please try again." }) });
    await userEvent.type(nameField(), "December");

    await save();

    expect(screen.getByRole("alert")).toHaveTextContent("Not saved. Please try again.");
    expect(nameField()).toHaveValue("December");
    expect(screen.getByRole("button", { name: "Save budget" })).toHaveFocus();
  });

  describe("for a saved budget", () => {
    const SAVED_INPUT: BudgetInput = {
      name: "December",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      expectedIncome: "20,000.00",
      plannedExpenses: [
        { category: "food", amount: "6,000.00" },
        { category: "transport", amount: "2,000.00" },
      ],
    };

    it("starts with all of its values, and saves what is then changed", async () => {
      const { onSave } = renderForm({ budget: DECEMBER });

      expect(nameField()).toHaveValue("December");
      expect(startDate()).toHaveValue("2026-12-01");
      expect(endDate()).toHaveValue("2026-12-31");
      expect(dateRange()).toHaveDisplayValue("Custom range");
      expect(incomeField()).toHaveValue("20,000.00");
      expect(allRows()).toHaveLength(2);
      expect(category(1)).toHaveValue("food");
      expect(amount(1)).toHaveValue("6,000.00");
      expect(category(2)).toHaveValue("transport");
      expect(screen.queryByRole("button", { name: "Save budget" })).not.toBeInTheDocument();
      await userEvent.clear(amount(1));
      await userEvent.type(amount(1), "2000");
      await press("Save changes");

      expect(onSave).toHaveBeenCalledExactlyOnceWith({
        ...SAVED_INPUT,
        plannedExpenses: [{ category: "food", amount: "2,000" }, SAVED_INPUT.plannedExpenses[1]],
      });
    });

    it("starts with the preset that has exactly its dates", () => {
      renderForm({ budget: { ...DECEMBER, startDate: "2026-12-24", endDate: "2026-12-30" } });

      expect(dateRange()).toHaveDisplayValue("1 week");
      expectNoDateFields();
    });

    it("copies it to the next range, as a new budget", async () => {
      const { onSave } = renderForm({ budget: DECEMBER, isCopy: true });

      expect(nameField()).toHaveValue("December");
      expect(startDate()).toHaveValue("2027-01-01");
      expect(endDate()).toHaveValue("2027-01-31");
      expect(dateRange()).toHaveDisplayValue("Custom range");
      await press("Save budget");

      expect(onSave).toHaveBeenCalledExactlyOnceWith({
        ...SAVED_INPUT,
        startDate: "2027-01-01",
        endDate: "2027-01-31",
      });
    });

    it("leaves the dates of a copy empty when there is no range after it", () => {
      renderForm({ budget: { ...DECEMBER, nextRange: null }, isCopy: true });

      expect(startDate()).toHaveValue("");
      expect(endDate()).toHaveValue("");
    });
  });
});
