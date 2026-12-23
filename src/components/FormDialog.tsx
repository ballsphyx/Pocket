import { type ReactNode, type Ref, type RefObject, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import type { FormHandle } from "./use-form";

interface FormDialogProps {
  title: string;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
  /** Shows the form, which must pass on both. */
  children: (form: Ref<FormHandle>, onCancel: () => void) => ReactNode;
}

/** A form over the page. Asks before closing would lose changes, and stays open while saving. */
export function FormDialog({ title, onClose, fallbackFocus, children }: FormDialogProps) {
  const [discardMessage, setDiscardMessage] = useState<string | null>(null);
  const form = useRef<FormHandle>(null);

  function handleCancel() {
    if (form.current?.isSaving) {
      return;
    }
    if (form.current?.hasChanges()) {
      setDiscardMessage(form.current.discardMessage);
    } else {
      onClose();
    }
  }

  function handleDiscard() {
    // The question has to close first. While it is open, nothing behind it can receive focus.
    flushSync(() => setDiscardMessage(null));
    onClose();
  }

  return (
    <>
      <Dialog title={title} onCancel={handleCancel} fallbackFocus={fallbackFocus}>
        {children(form, handleCancel)}
      </Dialog>
      {discardMessage !== null && (
        <Dialog title="Discard your changes?" onCancel={() => setDiscardMessage(null)}>
          <div className="flex flex-col gap-3">
            <p className="mb-1">{discardMessage}</p>
            <Button onClick={() => setDiscardMessage(null)}>Keep editing</Button>
            <Button variant="danger" onClick={handleDiscard}>
              Discard changes
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
