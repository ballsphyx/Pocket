import { useEffect, useState } from "react";
import type { CommandResult } from "../api/types";

/**
 * What Rust works out from the values of a form, again after every change. Null until the first answer.
 * `preview` must be the same function every time.
 */
export function usePreview<Input extends object, Preview>(
  input: Input,
  preview: (input: Input) => Promise<CommandResult<Preview>>,
): Preview | null {
  const [latest, setLatest] = useState<Preview | null>(null);
  // The input is a new object whenever the form is drawn, but only its values matter
  const values = JSON.stringify(input);

  useEffect(() => {
    let isOutdated = false;
    void preview(JSON.parse(values) as Input).then((result) => {
      if (result.ok && !isOutdated) {
        setLatest(result.value);
      }
    });
    return () => {
      isOutdated = true;
    };
  }, [values, preview]);

  return latest;
}
