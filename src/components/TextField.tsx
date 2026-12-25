import { CONTROL_CLASSES, FieldFrame, type FieldProps } from "./FieldFrame";

interface TextFieldProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  /** The ID of a text elsewhere that also describes the field. */
  descriptionId?: string;
  multiline?: boolean;
  /** Asks for a keyboard with only digits, where there is one on screen. */
  isNumber?: boolean;
}

export function TextField({
  value,
  onChange,
  multiline = false,
  isNumber = false,
  ...frameProps
}: TextFieldProps) {
  return (
    <FieldFrame {...frameProps}>
      {(controlAttributes) => {
        const attributes = {
          ...controlAttributes,
          value,
          onChange: (event: { target: { value: string } }) => onChange(event.target.value),
          className: CONTROL_CLASSES,
        };
        return multiline ? (
          <textarea rows={3} {...attributes} />
        ) : (
          <input type="text" inputMode={isNumber ? "numeric" : undefined} {...attributes} />
        );
      }}
    </FieldFrame>
  );
}
