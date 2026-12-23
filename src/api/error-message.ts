import type { CommandError } from "./types";

export function getErrorMessage(error: CommandError): string {
  return error.kind === "validation"
    ? error.fields.map(({ message }) => message).join(" ")
    : error.message;
}
