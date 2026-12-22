import { type RefObject, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Categories, CommandError, Entry, EntryInput } from "../api/types";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { EntryForm, type EntryFormHandle } from "./EntryForm";

interface EditEntryDialogProps {
  entry: Entry;
  categories: Categories;
  /** Saves the changes, and returns the error if that fails. */
  onSave: (input: EntryInput) => Promise<CommandError | null>;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

export function EditEntryDialog({
  entry,
  categories,
  onSave,
  onClose,
  fallbackFocus,
}: EditEntryDialogProps) {
  const [isAskingToDiscard, setIsAskingToDiscard] = useState(false);
  const form = useRef<EntryFormHandle>(null);

  function handleCancel() {
    if (form.current?.isSaving) {
      return;
    }
    if (form.current?.hasChanges()) {
      setIsAskingToDiscard(true);
    } else {
      onClose();
    }
  }

  function handleDiscard() {
    // The question has to close first. While it is open, nothing behind it can receive focus.
    flushSync(() => setIsAskingToDiscard(false));
    onClose();
  }

  return (
    <>
      <Dialog title="Edit entry" onCancel={handleCancel} fallbackFocus={fallbackFocus}>
        <EntryForm
          ref={form}
          entry={entry}
          categories={categories}
          onSave={onSave}
          onCancel={handleCancel}
        />
      </Dialog>
      {isAskingToDiscard && (
        <Dialog title="Discard your changes?" onCancel={() => setIsAskingToDiscard(false)}>
          <div className="flex flex-col gap-3">
            <p className="mb-1">The entry will stay as it was before you opened it.</p>
            <Button onClick={() => setIsAskingToDiscard(false)}>Keep editing</Button>
            <Button variant="danger" onClick={handleDiscard}>
              Discard changes
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
