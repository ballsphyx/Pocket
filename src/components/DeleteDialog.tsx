import { type ReactNode, type RefObject, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getErrorMessage } from "../api/error-message";
import type { CommandError } from "../api/types";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { ErrorMessage } from "./ErrorMessage";

interface DeleteDialogProps {
  /** What is deleted, such as "entry". */
  noun: string;
  /** Says which one it is. */
  children: ReactNode;
  /** Deletes it, and returns the error if that fails. */
  onDelete: () => Promise<CommandError | null>;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

/** Asks before something is deleted for good. After a failure, it stays open and says what went wrong. */
export function DeleteDialog({
  noun,
  children,
  onDelete,
  onClose,
  fallbackFocus,
}: DeleteDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();

  function handleCancel() {
    if (!isDeleting) {
      onClose();
    }
  }

  async function handleDelete() {
    setIsDeleting(true);
    setFailureMessage(null);

    const error = await onDelete();

    // A disabled button cannot receive focus, so it has to be enabled on screen first
    flushSync(() => {
      setIsDeleting(false);
      setFailureMessage(error && `Not deleted. ${getErrorMessage(error)}`);
    });
    if (error) {
      deleteButton.current?.focus();
    }
  }

  return (
    <Dialog
      title={`Delete this ${noun}?`}
      descriptionId={descriptionId}
      onCancel={handleCancel}
      fallbackFocus={fallbackFocus}
    >
      <div className="flex flex-col gap-3">
        <div id={descriptionId} className="mb-1">
          {children}
          <p className="mt-3">This cannot be undone.</p>
        </div>
        {failureMessage !== null && <ErrorMessage>{failureMessage}</ErrorMessage>}
        <Button onClick={handleCancel} disabled={isDeleting}>
          {`Keep ${noun}`}
        </Button>
        <Button ref={deleteButton} variant="danger" onClick={handleDelete} disabled={isDeleting}>
          {`Delete ${noun}`}
        </Button>
      </div>
    </Dialog>
  );
}
