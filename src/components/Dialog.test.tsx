import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "./Dialog";

interface ExampleProps {
  onCancel?: () => void;
  /** Removes the button that opened the dialog, as deleting an entry does. */
  isOpenerRemoved?: boolean;
}

function Example({ onCancel = () => {}, isOpenerRemoved = false }: ExampleProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [wasOpened, setWasOpened] = useState(false);
  const list = useRef<HTMLElement>(null);
  return (
    <>
      <section ref={list} aria-label="List" tabIndex={-1}>
        {!(wasOpened && isOpenerRemoved) && (
          <button
            type="button"
            onClick={() => {
              setIsOpen(true);
              setWasOpened(true);
            }}
          >
            Open
          </button>
        )}
      </section>
      {isOpen && (
        <Dialog title="Delete this entry?" onCancel={onCancel} fallbackFocus={list}>
          <button type="button" onClick={() => setIsOpen(false)}>
            Close
          </button>
        </Dialog>
      )}
    </>
  );
}

async function openExample(props: ExampleProps = {}) {
  render(<Example {...props} />);
  await userEvent.click(screen.getByRole("button", { name: "Open" }));
  return screen.getByRole<HTMLDialogElement>("dialog", { name: "Delete this entry?" });
}

describe("Dialog", () => {
  it("can have a control beside its title, but starts in its content", () => {
    render(
      <Dialog title="New loan" control={<button type="button">Switch</button>} onCancel={() => {}}>
        <input aria-label="Name" />
      </Dialog>,
    );

    const title = screen.getByRole("heading", { name: "New loan" });
    expect(title.parentElement).toContainElement(screen.getByRole("button", { name: "Switch" }));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
  });

  it("opens over everything else and moves focus into it", async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");

    const dialog = await openExample();

    expect(showModal).toHaveBeenCalledOnce();
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it("only asks to be cancelled on Escape, so that changes are not lost", async () => {
    const onCancel = vi.fn();
    const dialog = await openExample({ onCancel });

    const cancelEvent = createEvent("cancel", dialog, { cancelable: true });
    fireEvent(dialog, cancelEvent);

    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(onCancel).toHaveBeenCalledOnce();
    expect(dialog).toBeVisible();
  });

  it("handles the Escape key before the browser, which may close the dialog without asking", async () => {
    const onCancel = vi.fn();
    const dialog = await openExample({ onCancel });
    const button = screen.getByRole("button", { name: "Close" });

    const isDefaultAllowed = fireEvent.keyDown(button, { key: "Escape" });

    expect(isDefaultAllowed).toBe(false);
    expect(onCancel).toHaveBeenCalledOnce();
    expect(dialog).toBeVisible();
  });

  it("leaves Escape alone while it cancels unfinished text from an input method", async () => {
    const onCancel = vi.fn();
    await openExample({ onCancel });
    const button = screen.getByRole("button", { name: "Close" });

    fireEvent.keyDown(button, { key: "Escape", isComposing: true });

    expect(onCancel).not.toHaveBeenCalled();
  });

  it("stays open when the browser closes it without asking", async () => {
    const onCancel = vi.fn();
    const dialog = await openExample({ onCancel });

    dialog.close();
    fireEvent(dialog, new Event("close"));

    expect(onCancel).toHaveBeenCalledOnce();
    expect(dialog).toBeVisible();
  });

  it("returns focus to the control that opened it", async () => {
    await openExample();

    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });

  it("moves focus to the fallback when that control is gone", async () => {
    await openExample({ isOpenerRemoved: true });

    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.getByRole("region", { name: "List" })).toHaveFocus();
  });
});
