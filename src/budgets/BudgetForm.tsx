import { type Ref, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type {
  Budget,
  BudgetInput,
  BudgetPreset,
  Categories,
  CommandError,
  DateRange,
  DueLoan,
  Loan,
  PlannedExpense,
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
import {
  addEmptyRow,
  changeRow,
  fillDueLoans,
  type PlannedRows,
  readRows,
  removeRow,
  startRows,
} from "./fill-due-loans";
import { PlannedExpenseFields } from "./PlannedExpenseFields";
import { listPlanOptions } from "./plan-options";
import { useBudgetPreview } from "./use-budget-preview";
import { useDueLoans } from "./use-due-loans";

const NO_DATES: DateRange = { startDate: "", endDate: "" };
/** The choice for dates that the user fills in, beside the keys of the presets. */
const CUSTOM_RANGE = "custom";
/** Refuses to save without a message of its own, because one is already shown. */
const NOT_READY: CommandError = { kind: "validation", fields: [] };

interface BudgetFormProps {
  /** The saved budget with whose values the form starts. */
  budget?: Budget;
  /** Whether they are for a new budget, right after that one. */
  isCopy?: boolean;
  /** Whether the loans that are due and not planned in the saved budget are filled in as further rows. */
  addsDueLoans?: boolean;
  categories: Categories;
  presets: BudgetPreset[];
  /** Every loan. */
  loans: Loan[];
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
  addsDueLoans = false,
  categories,
  presets,
  loans,
  onSave,
  onCancel,
  ref,
}: BudgetFormProps) {
  const isEdit = budget !== undefined && !isCopy;
  const [start] = useState(() => {
    if (!budget) {
      return createNewStart(presets);
    }
    return isCopy ? createCopyStart(budget, loans) : createSavedStart(budget, addsDueLoans);
  });
  const [startInput] = useState<BudgetInput>(() => ({
    ...start.input,
    plannedExpenses: readRows(start.planned),
  }));
  const [texts, setTexts] = useState({
    name: startInput.name,
    expectedIncome: startInput.expectedIncome,
  });
  const [planned, setPlanned] = useState(start.planned);
  const { rows } = planned;
  /** Those of the preset, or what the two fields showed when they last changed. The fields hold their own. */
  const [dates, setDates] = useState<DateRange>(startInput);
  // Not worked out from the dates, because the fields would go away while the user fills in those of a preset
  const [chosenRange, setChosenRange] = useState<BudgetPreset["key"] | typeof CUSTOM_RANGE>(
    () => presets.find((preset) => hasSameDates(preset, startInput))?.key ?? CUSTOM_RANGE,
  );
  const startDate = useRef<DateFieldHandle>(null);
  const endDate = useRef<DateFieldHandle>(null);
  const rangeArea = useRef<HTMLDivElement>(null);
  const rowList = useRef<HTMLDivElement>(null);
  const totalsId = useId();

  const values = {
    ...texts,
    plannedExpenses: readRows(planned),
  };
  const readDates = () => ({
    startDate: startDate.current?.read() ?? dates.startDate,
    endDate: endDate.current?.read() ?? dates.endDate,
  });
  const dueLoans = useDueLoans(followDates);
  const form = useForm<BudgetInput>({
    startInput,
    readInput: () => ({ ...values, ...readDates() }),
    onSave: saveOnceFilled,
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
  const options = listPlanOptions(categories, loans, isEdit ? budget : undefined);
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
    const changedDates = readDates();
    setDates(changedDates);
    if (!isEdit) {
      void dueLoans.load(changedDates);
    }
  }

  /** Fills in what is due on the chosen dates. */
  function followDates(due: DueLoan[]) {
    setPlanned((current) => fillDueLoans(current, due));
    form.clearRowMessages();
  }

  async function tryAgain() {
    if (await dueLoans.load(readDates())) {
      // The button goes away, and would take focus with it
      rangeArea.current?.querySelector("select")?.focus();
    }
  }

  /** Waits for the loans that are due on the dates in `input`. */
  async function saveOnceFilled(input: BudgetInput): Promise<CommandError | null> {
    const due = await dueLoans.readLatest();
    if (due === null) {
      return onSave(input);
    }
    return due.ok
      ? onSave({ ...input, plannedExpenses: readRows(fillDueLoans(planned, due.value)) })
      : NOT_READY;
  }

  /** The fields of a custom range start with the dates that were chosen before. */
  function chooseRange(key: string | null) {
    const preset = presets.find((candidate) => candidate.key === key);
    setChosenRange(preset?.key ?? CUSTOM_RANGE);
    if (preset) {
      setDates({ startDate: preset.startDate, endDate: preset.endDate });
      form.clearFieldMessages("startDate", "endDate");
      if (!isEdit) {
        dueLoans.forget();
        followDates(preset.dueLoans);
      }
    }
  }

  /** Shows other rows, and moves focus to the category of one of them. */
  function replaceRows(changed: PlannedRows, focusedIndex: number) {
    flushSync(() => {
      setPlanned(changed);
      form.clearRowMessages();
    });
    rowList.current?.querySelectorAll("select")[focusedIndex]?.focus();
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
      <div ref={rangeArea} className="flex flex-col gap-1">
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
        {dueLoans.hasFailed && (
          <div data-before-saving className="flex flex-col items-start gap-3">
            <ErrorMessage>
              The loans that are due on these dates could not be loaded.
            </ErrorMessage>
            <Button onClick={tryAgain}>Try again</Button>
          </div>
        )}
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
              options={options.filter(
                ({ key }) => key === row.category || rows.every(({ category }) => category !== key),
              )}
              categoryError={fieldMessages[inRow("plannedCategory", index)]}
              amountError={fieldMessages[inRow("plannedAmount", index)]}
              onChangeCategory={(category) => {
                setPlanned((current) => changeRow(current, row.id, { category }));
                form.clearFieldMessages(inRow("plannedCategory", index));
              }}
              onChangeAmount={(amount) => {
                setPlanned((current) => changeRow(current, row.id, { amount }));
                form.clearFieldMessages(inRow("plannedAmount", index));
              }}
              onPasteRefused={(message) =>
                form.showFieldMessage(inRow("plannedAmount", index), message)
              }
              onRemove={
                rows.length > 1
                  ? () => replaceRows(removeRow(planned, row.id), Math.max(index - 1, 0))
                  : undefined
              }
            />
          ))}
        </div>
        {rows.length < options.length && (
          <Button onClick={() => replaceRows(addEmptyRow(planned), rows.length)}>
            Add category
          </Button>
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

/** What the form shows when it opens. */
interface FormStart {
  input: Omit<BudgetInput, "plannedExpenses">;
  planned: PlannedRows;
}

/** A new budget is for a month from today until the user chooses something else. */
function createNewStart(presets: BudgetPreset[]): FormStart {
  const month = presets.find(({ key }) => key === "month");
  const { startDate, endDate } = month ?? NO_DATES;
  return {
    input: { name: "", startDate, endDate, expectedIncome: "" },
    planned: fillDueLoans(addEmptyRow(startRows([])), month?.dueLoans ?? []),
  };
}

/** The values of a saved budget, with the loans that it does not plan if the user asked for them. */
function createSavedStart(budget: Budget, addsDueLoans: boolean): FormStart {
  const due = addsDueLoans ? budget.dueNotPlanned : [];
  return {
    input: createInputFrom(budget, budget),
    planned: startRows([
      ...budget.plannedExpenses.map(createRowFrom),
      ...due.map(({ category, dueCentavos }) => ({ category, amount: formatAmount(dueCentavos) })),
    ]),
  };
}

/**
 * The values of a budget for the range after it, or without dates when there is none. Loans are only copied when
 * they still have to be paid. Those with due dates are there only when they are due in the new range.
 */
function createCopyStart(budget: Budget, loans: Loan[]): FormStart {
  const loansWithoutDates = loans
    .filter(({ status, paymentCount }) => status !== "paid" && paymentCount === null)
    .map(({ budgetCategory }) => budgetCategory?.key);
  const copied = budget.plannedExpenses.filter(
    ({ category }) => !category.startsWith("loan-") || loansWithoutDates.includes(category),
  );
  return {
    input: createInputFrom(budget, budget.nextRange ?? NO_DATES),
    planned: fillDueLoans(startRows(copied.map(createRowFrom)), budget.nextDueLoans),
  };
}

function createInputFrom(budget: Budget, { startDate, endDate }: DateRange): FormStart["input"] {
  return {
    name: budget.name,
    startDate,
    endDate,
    expectedIncome: formatAmount(budget.expectedIncomeCentavos),
  };
}

function createRowFrom({ category, plannedCentavos }: PlannedExpense): PlannedExpenseInput {
  return { category, amount: formatAmount(plannedCentavos) };
}

function hasSameDates(first: DateRange, second: DateRange): boolean {
  return first.startDate === second.startDate && first.endDate === second.endDate;
}
