import { type RefObject, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Categories, CommandError, Entry } from "../api/types";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { ErrorMessage } from "../components/StatusMessage";
import { formatDateTime } from "../format/date-time";
import { describeEntry, findCategoryLabel, getErrorMessage } from "./describe-entry";

interface DeleteEntryDialogProps {
  entry: Entry;
  categories: Categories;
  /** Deletes the entry, and returns the error if that fails. */
  onDelete: () => Promise<CommandError | null>;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

export function DeleteEntryDialog({
  entry,
  categories,
  onDelete,
  onClose,
  fallbackFocus,
}: DeleteEntryDialogProps) {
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
      title="Delete this entry?"
      descriptionId={descriptionId}
      onCancel={handleCancel}
      fallbackFocus={fallbackFocus}
    >
      <div className="flex flex-col gap-3">
        <div id={descriptionId} className="mb-1">
          <p className="font-semibold wrap-anywhere">{describeEntry(entry)}</p>
          <p>{findCategoryLabel(categories, entry)}</p>
          <p>{formatDateTime(entry.occurredAt)}</p>
          <p className="mt-3">This cannot be undone.</p>
        </div>
        {failureMessage !== null && <ErrorMessage>{failureMessage}</ErrorMessage>}
        <Button onClick={handleCancel} disabled={isDeleting}>
          Keep entry
        </Button>
        <Button ref={deleteButton} variant="danger" onClick={handleDelete} disabled={isDeleting}>
          Delete entry
        </Button>
      </div>
    </Dialog>
  );
}
