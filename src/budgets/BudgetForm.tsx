import { type Ref, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type {
  Budget,
  BudgetInput,
  BudgetPreset,
  Categories,
  CommandError,
  DateRange,
  PlannedExpenseInput,
} from "../api/types";
import { AmountField } from "../components/AmountField";
import { Button } from "../components/Button";
import { DateField, type DateFieldHandle } from "../components/DateField";
import { ErrorMessage } from "../components/ErrorMessage";
import { RequiredMark } from "../components/FieldFrame";
import { Form } from "../components/Form";
import { SelectField } from "../components/SelectField";
import { TextField } from "../components/TextField";
import { type FormHandle, inRow, useForm } from "../components/use-form";
import { formatDateRange } from "../format/date-time";
import { formatAmount } from "../format/peso";
import {
  describeDayCount,
  describeLeftToPlan,
  describePlanned,
  PRESET_LABELS,
} from "./describe-budget";
import { PlannedExpenseFields } from "./PlannedExpenseFields";
import { useBudgetPreview } from "./use-budget-preview";

/** The ID only tells the rows on screen apart. */
type Row = PlannedExpenseInput & { id: number };

const EMPTY_PLANNED_EXPENSE: PlannedExpenseInput = { category: null, amount: "" };
const NO_DATES: DateRange = { startDate: "", endDate: "" };
/** The choice for dates that the user fills in, beside the keys of the presets. */
const CUSTOM_RANGE = "custom";

interface BudgetFormProps {
  /** The saved budget with whose values the form starts. */
  budget?: Budget;
  /** Whether they are for a new budget, right after that one. */
  isCopy?: boolean;
  categories: Categories;
  presets: BudgetPreset[];
  /** Saves the values, and returns the error if that fails. */
  onSave: (input: BudgetInput) => Promise<CommandError | null>;
  /** Adds a "Cancel" button. */
  onCancel?: () => void;
  ref?: Ref<FormHandle>;
}

/** The form for a new, copied, or saved budget. */
export function BudgetForm({
  budget,
  isCopy = false,
  categories,
  presets,
  onSave,
  onCancel,
  ref,
}: BudgetFormProps) {
  const isEdit = budget !== undefined && !isCopy;
  const [startInput] = useState(() =>
    budget ? createInputFrom(budget, isCopy) : createNewInput(presets),
  );
  const [texts, setTexts] = useState({
    name: startInput.name,
    expectedIncome: startInput.expectedIncome,
  });
  const [rows, setRows] = useState<Row[]>(() =>
    startInput.plannedExpenses.map((planned, id) => ({ ...planned, id })),
  );
  const nextRowId = useRef(rows.length);
  /** Those of the preset, or what the two fields showed when they last changed. The fields hold their own. */
  const [dates, setDates] = useState<DateRange>(startInput);
  // Not worked out from the dates, because the fields would go away while the user fills in those of a preset
  const [chosenRange, setChosenRange] = useState<BudgetPreset["key"] | typeof CUSTOM_RANGE>(
    () => presets.find((preset) => hasSameDates(preset, startInput))?.key ?? CUSTOM_RANGE,
  );
  const startDate = useRef<DateFieldHandle>(null);
  const endDate = useRef<DateFieldHandle>(null);
  const rowList = useRef<HTMLDivElement>(null);
  const totalsId = useId();

  const values = {
    ...texts,
    plannedExpenses: rows.map(({ category, amount }) => ({ category, amount })),
  };
  const readDates = () => ({
    startDate: startDate.current?.read() ?? dates.startDate,
    endDate: endDate.current?.read() ?? dates.endDate,
  });
  const form = useForm<BudgetInput>({
    startInput,
    readInput: () => ({ ...values, ...readDates() }),
    onSave,
    discardMessage: isEdit
      ? "The budget will stay as it was before you opened it."
      : "The new budget will not be saved.",
    ref,
  });
  const { fieldMessages } = form;
  const preview = useBudgetPreview({
    ...values,
    startDate: dates.startDate,
    endDate: dates.endDate,
  });
  const isCustomRange = chosenRange === CUSTOM_RANGE;
  const dayCount = preview?.dayCount ?? null;
  const rangeTexts = [
    // The fields already show the dates of a custom range
    ...(isCustomRange ? [] : [formatDateRange(dates)]),
    ...(dayCount === null ? [] : [describeDayCount(dayCount)]),
  ];

  function handleDateChange(field: "startDate" | "endDate") {
    form.clearFieldMessages(field);
    if (dates.endDate !== "" && dates.endDate < dates.startDate) {
      // The message about their order is beside the end, but changing either can solve it. Dates in this
      // form are in order when their texts are
      form.clearFieldMessages("endDate");
    }
    setDates(readDates());
  }

  /** The fields of a custom range start with the dates that were chosen before. */
  function chooseRange(key: string | null) {
    const preset = presets.find((candidate) => candidate.key === key);
    setChosenRange(preset?.key ?? CUSTOM_RANGE);
    if (preset) {
      setDates({ startDate: preset.startDate, endDate: preset.endDate });
      form.clearFieldMessages("startDate", "endDate");
    }
  }

  function changeRow(index: number, changes: Partial<PlannedExpenseInput>) {
    setRows((current) =>
      current.map((row, position) => (position === index ? { ...row, ...changes } : row)),
    );
  }

  /** Shows other rows, and moves focus to the category of one of them. */
  function replaceRows(newRows: Row[], focusedIndex: number) {
    flushSync(() => {
      setRows(newRows);
      form.clearRowMessages();
    });
    rowList.current?.querySelectorAll("select")[focusedIndex]?.focus();
  }

  function addRow() {
    const id = nextRowId.current;
    nextRowId.current += 1;
    replaceRows([...rows, { ...EMPTY_PLANNED_EXPENSE, id }], rows.length);
  }

  function removeRow(index: number) {
    replaceRows(
      rows.filter((_, position) => position !== index),
      Math.max(index - 1, 0),
    );
  }

  return (
    <Form state={form} saveLabel={isEdit ? "Save changes" : "Save budget"} onCancel={onCancel}>
      <TextField
        label="Name"
        required
        value={texts.name}
        onChange={(name) => {
          setTexts({ ...texts, name });
          form.clearFieldMessages("name");
        }}
        error={fieldMessages.name}
      />
      <div className="flex flex-col gap-1">
        <SelectField
          label="Date range"
          required
          options={[
            ...presets.map(({ key }) => ({ key, label: PRESET_LABELS[key] })),
            { key: CUSTOM_RANGE, label: "Custom range" },
          ]}
          value={chosenRange}
          onChange={chooseRange}
        />
        {isCustomRange && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <DateField
              ref={startDate}
              label="Start date"
              required
              initialValue={dates.startDate}
              onChange={() => handleDateChange("startDate")}
              error={fieldMessages.startDate}
            />
            <DateField
              ref={endDate}
              label="End date"
              required
              initialValue={dates.endDate}
              onChange={() => handleDateChange("endDate")}
              error={fieldMessages.endDate}
            />
          </div>
        )}
        {/* Focus stays on the range or date, so this has to say it by itself. Its line stays when there is
            nothing to say, so that the fields below do not move */}
        <p aria-live="polite" className="min-h-6 text-faded">
          {rangeTexts.join(" · ")}
        </p>
      </div>
      <AmountField
        label="Expected income"
        required
        hint="What you can spend in this budget. It does not change your balances."
        value={texts.expectedIncome}
        onChange={(expectedIncome) => {
          setTexts({ ...texts, expectedIncome });
          form.clearFieldMessages("expectedIncome");
        }}
        onPasteRefused={(message) => form.showFieldMessage("expectedIncome", message)}
        error={fieldMessages.expectedIncome}
      />
      <fieldset aria-describedby={totalsId} className="flex min-w-0 flex-col gap-3">
        <legend className="mb-1 font-medium">
          Planned expenses
          <RequiredMark />
        </legend>
        <div ref={rowList} className="@container flex flex-col gap-3">
          {rows.map((row, index) => (
            <PlannedExpenseFields
              key={row.id}
              number={index + 1}
              planned={row}
              options={categories.expense.filter(
                ({ key }) => key === row.category || rows.every(({ category }) => category !== key),
              )}
              categoryError={fieldMessages[inRow("plannedCategory", index)]}
              amountError={fieldMessages[inRow("plannedAmount", index)]}
              onChangeCategory={(category) => {
                changeRow(index, { category });
                form.clearFieldMessages(inRow("plannedCategory", index));
              }}
              onChangeAmount={(amount) => {
                changeRow(index, { amount });
                form.clearFieldMessages(inRow("plannedAmount", index));
              }}
              onPasteRefused={(message) =>
                form.showFieldMessage(inRow("plannedAmount", index), message)
              }
              onRemove={rows.length > 1 ? () => removeRow(index) : undefined}
            />
          ))}
        </div>
        {rows.length < categories.expense.length && (
          <Button onClick={addRow}>Add category</Button>
        )}
        {fieldMessages.plannedExpenses !== undefined && (
          <ErrorMessage>{fieldMessages.plannedExpenses}</ErrorMessage>
        )}
        <div id={totalsId} className="min-h-12 tabular-nums">
          {preview !== null && (
            <>
              <p className="wrap-anywhere">{describePlanned(preview.plannedCentavos)}</p>
              {preview.leftToPlanCentavos !== null && (
                <p className="wrap-anywhere text-faded">
                  {describeLeftToPlan(preview.leftToPlanCentavos)}
                </p>
              )}
            </>
          )}
        </div>
      </fieldset>
    </Form>
  );
}

/** A new budget is for a month from today until the user chooses something else. */
function createNewInput(presets: BudgetPreset[]): BudgetInput {
  const { startDate, endDate } = presets.find(({ key }) => key === "month") ?? NO_DATES;
  return {
    name: "",
    startDate,
    endDate,
    expectedIncome: "",
    plannedExpenses: [EMPTY_PLANNED_EXPENSE],
  };
}

/** The values of a saved budget. A copy is for the range after it, or has no dates when there is none. */
function createInputFrom(budget: Budget, isCopy: boolean): BudgetInput {
  const { startDate, endDate } = isCopy ? (budget.nextRange ?? NO_DATES) : budget;
  return {
    name: budget.name,
    startDate,
    endDate,
    expectedIncome: formatAmount(budget.expectedIncomeCentavos),
    plannedExpenses: budget.plannedExpenses.map(({ category, plannedCentavos }) => ({
      category,
      amount: formatAmount(plannedCentavos),
    })),
  };
}

function hasSameDates(first: DateRange, second: DateRange): boolean {
  return first.startDate === second.startDate && first.endDate === second.endDate;
}
