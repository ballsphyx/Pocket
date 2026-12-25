import type { PlannedExpenseInput } from "../api/types";
import { AmountField } from "../components/AmountField";
import { Button } from "../components/Button";
import { LineIcon } from "../components/LineIcon";
import { SelectField } from "../components/SelectField";
import { Tooltip } from "../components/Tooltip";
import type { PlanOption } from "./plan-options";

/** A cross. */
const REMOVE_ICON = "M4 4l8 8M12 4l-8 8";

interface PlannedExpenseFieldsProps {
  /** Counts from 1. */
  number: number;
  planned: PlannedExpenseInput;
  /** Those that no other planned expense has. */
  options: PlanOption[];
  categoryError?: string;
  amountError?: string;
  onChangeCategory: (category: string | null) => void;
  onChangeAmount: (amount: string) => void;
  onPasteRefused: (message: string) => void;
  /** Without it, there is no button to remove this one. */
  onRemove?: () => void;
}

/** One category or loan, and how much to spend on it. In a narrow form, the amount is below its category. */
export function PlannedExpenseFields({
  number,
  planned: { category, amount },
  options,
  categoryError,
  amountError,
  onChangeCategory,
  onChangeAmount,
  onPasteRefused,
  onRemove,
}: PlannedExpenseFieldsProps) {
  const name = `Planned expense ${number}`;
  // A column for a button that is not there would still leave its gap
  const columns = onRemove
    ? "grid-cols-[minmax(0,1fr)_auto] @sm:grid-cols-[minmax(0,1fr)_auto_auto]"
    : "grid-cols-1 @sm:grid-cols-[minmax(0,1fr)_auto]";
  const chosen = options.find(({ key }) => key === category);

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{name}</legend>
      <div className={`grid items-start gap-2 ${columns}`}>
        <SelectField
          label="Category"
          isLabelHidden
          placeholder="Choose a category"
          required
          options={options.map(({ key, label, details }) => ({
            key,
            // A closed list has one line, so what is chosen has its details below it
            label: key === category ? label : [label, ...details].join(" · "),
          }))}
          hint={chosen?.details.join(" · ")}
          value={category}
          onChange={onChangeCategory}
          error={categoryError}
        />
        <div className="col-start-1 @sm:col-start-2 @sm:row-start-1 @sm:w-40">
          <AmountField
            label="Amount"
            isLabelHidden
            required
            value={amount}
            onChange={onChangeAmount}
            onPasteRefused={onPasteRefused}
            error={amountError}
          />
        </div>
        {onRemove && (
          <div className="col-start-2 row-start-1 @sm:col-start-3">
            <Tooltip text="Remove" side="belowFromRight">
              <Button
                variant="icon"
                accessibleName={`Remove ${chosen?.label ?? name.toLowerCase()}`}
                onClick={onRemove}
              >
                <LineIcon path={REMOVE_ICON} className="size-4" />
              </Button>
            </Tooltip>
          </div>
        )}
      </div>
    </fieldset>
  );
}
