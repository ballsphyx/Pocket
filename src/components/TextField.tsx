import { CONTROL_CLASSES, FieldFrame, type FieldProps } from "./FieldFrame";

interface TextFieldProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  multiline?: boolean;
}

export function TextField({
  value,
  onChange,
  multiline = false,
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
          <input type="text" {...attributes} />
        );
      }}
    </FieldFrame>
  );
}
