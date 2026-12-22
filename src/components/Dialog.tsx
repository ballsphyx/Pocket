import { type KeyboardEvent, type ReactNode, type RefObject, useId, useLayoutEffect, useRef } from "react";

interface DialogProps {
  title: string;
  /** The ID of the text that a screen reader should read out after the title. */
  descriptionId?: string;
  /** Called when the user presses Escape. The dialog stays open until it is no longer rendered. */
  onCancel: () => void;
  /** Receives focus after closing if the control that opened the dialog is gone by then. */
  fallbackFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/** Opens over everything else as soon as it is rendered, and keeps the rest out of reach. */
export function Dialog({
  title,
  descriptionId,
  onCancel,
  fallbackFocus,
  children,
}: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Runs before the dialog leaves the page, while the browser can still close it properly
  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    focusChosenOption();

    return () => {
      element?.close();
      if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) {
        opener.focus();
      } else {
        fallbackFocus?.current?.focus({ preventScroll: true });
      }
    };
  }, [fallbackFocus]);

  /**
   * Browsers close a dialog without asking when Escape is pressed again and again, which would lose
   * changes. They do nothing when the key press itself is handled.
   */
  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onCancel();
    }
  }

  /** Covers what `handleKeyDown` cannot see, such as Escape while nothing has focus. */
  function handleClose() {
    if (dialog.current?.open === false) {
      dialog.current.showModal();
      onCancel();
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onKeyDown={handleKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClose={handleClose}
      // The two calculated sizes keep the page's own margin around the dialog in any window. The
      // theme's sizes are either fixed or fill the window
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-panel p-4 text-ink glass-floating backdrop:bg-backdrop md:p-6"
    >
      <h2 id={titleId} className="mb-4 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

/** Browsers start on the first of several options, even when another one is chosen. */
function focusChosenOption() {
  const focused = document.activeElement;
  if (focused instanceof HTMLInputElement && focused.type === "radio" && !focused.checked) {
    const chosen = focused.closest("fieldset")?.querySelector<HTMLInputElement>(":checked");
    chosen?.focus();
  }
}
