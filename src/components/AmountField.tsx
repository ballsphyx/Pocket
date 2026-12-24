import type { ChangeEvent, ClipboardEvent, KeyboardEvent, Ref } from "react";
import {
  formatTypedAmount,
  isTypedAmount,
  readPastedAmount,
  type TypedText,
} from "../format/amount-input";
import { CONTROL_CLASSES, FieldFrame, type FieldProps } from "./FieldFrame";

interface AmountFieldProps extends FieldProps {
  hint?: string;
  /** The amount as shown, without ₱. */
  value: string;
  onChange: (value: string) => void;
  /** Called with an explanation when pasted text is not an amount. */
  onPasteRefused: (message: string) => void;
  ref?: Ref<HTMLInputElement>;
}

export function AmountField({
  value,
  onChange,
  onPasteRefused,
  ref,
  ...frameProps
}: AmountFieldProps) {
  function showTypedText(input: HTMLInputElement, typed: TypedText) {
    const { text, position } = formatTypedAmount(typed);
    // React moves the typing position to the end when it changes a field's text. Changing the text
    // here first leaves nothing for React to change.
    input.value = text;
    input.setSelectionRange(position, position);
    onChange(text);
  }

  function handleChange({ target }: ChangeEvent<HTMLInputElement>) {
    const position = target.selectionStart ?? target.value.length;
    showTypedText(target, { text: target.value, position });
  }

  /** Steps over a comma, so that Backspace and Delete remove the digit behind it. */
  function handleKeyDown({ key, currentTarget }: KeyboardEvent<HTMLInputElement>) {
    const { selectionStart, selectionEnd, value: text } = currentTarget;
    if (selectionStart === null || selectionStart !== selectionEnd) {
      return;
    }
    if (key === "Backspace" && text[selectionStart - 1] === ",") {
      currentTarget.setSelectionRange(selectionStart - 1, selectionStart - 1);
    } else if (key === "Delete" && text[selectionStart] === ",") {
      currentTarget.setSelectionRange(selectionStart + 1, selectionStart + 1);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const input = event.currentTarget;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;

    const pasted = readPastedAmount(event.clipboardData.getData("text"));
    const text = `${input.value.slice(0, start)}${pasted}${input.value.slice(end)}`;
    if (pasted === null || !isTypedAmount(text)) {
      onPasteRefused("That could not be pasted. Copy only an amount, such as 1,250.50.");
      return;
    }
    showTypedText(input, { text, position: start + pasted.length });
  }

  return (
    <FieldFrame {...frameProps}>
      {(controlAttributes) => (
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-faded">
            ₱
          </span>
          <input
            {...controlAttributes}
            ref={ref}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            className={`${CONTROL_CLASSES} pl-8 tabular-nums`}
          />
        </div>
      )}
    </FieldFrame>
  );
}
