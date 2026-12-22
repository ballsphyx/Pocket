import { createEvent, fireEvent, screen } from "@testing-library/react";

/** Escape as a browser reports it to the dialog on top. jsdom does not do this for key presses. */
export function pressEscape() {
  const dialog = screen.getAllByRole("dialog").at(-1);
  if (!dialog) {
    throw new Error("There is no open dialog");
  }
  fireEvent(dialog, createEvent("cancel", dialog, { cancelable: true }));
}
