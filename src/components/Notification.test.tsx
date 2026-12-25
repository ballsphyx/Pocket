import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notification } from "./Notification";

describe("Notification", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is ready to announce before there is a message", () => {
    render(<Notification notification={null} />);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("announces a confirmation and shows it for 5 seconds", () => {
    render(<Notification notification={{ id: 1, title: "Expense saved." }} />);

    act(() => vi.advanceTimersByTime(4_999));
    expect(screen.getByRole("status")).toHaveTextContent("Expense saved.");

    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("shows the next message for its own full time", () => {
    const { rerender } = render(<Notification notification={{ id: 1, title: "First." }} />);
    act(() => vi.advanceTimersByTime(4_000));

    rerender(<Notification notification={{ id: 2, title: "Second." }} />);
    act(() => vi.advanceTimersByTime(4_999));

    expect(screen.getByRole("status")).toHaveTextContent("Second.");
    expect(screen.queryByText("First.")).not.toBeInTheDocument();
  });

  it("announces the same text again when it is a new message", () => {
    const { rerender } = render(<Notification notification={{ id: 1, title: "Saved." }} />);
    const firstAnnouncement = screen.getByText("Saved.");

    rerender(<Notification notification={{ id: 2, title: "Saved." }} />);

    // Screen readers announce a new element, but not one that stays the same
    expect(screen.getByText("Saved.")).not.toBe(firstAnnouncement);
  });

  it("shows details beside the title", () => {
    render(
      <Notification notification={{ id: 1, title: "Successfully logged", details: <b>₱5.00</b> }} />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Successfully logged ₱5.00");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  describe("with a button", () => {
    const onPress = vi.fn();
    const WITH_BUTTON = {
      id: 1,
      title: "Successfully recorded",
      details: "Home Credit",
      action: { name: "Open loan Home Credit", tooltip: "Open loan", onPress },
    };
    const button = () => screen.getByRole("button", { name: "Open loan Home Credit" });

    function renderWithButton() {
      const page = createRef<HTMLDivElement>();
      render(
        <>
          <div ref={page} tabIndex={-1} data-testid="page" />
          <Notification notification={WITH_BUTTON} fallbackFocus={page} />
        </>,
      );
    }

    it("lets only the button be pressed, and everything else through", () => {
      renderWithButton();

      expect(button().closest(".pointer-events-auto")).not.toBeNull();
      expect(screen.getByText("Home Credit").closest(".pointer-events-auto")).toBeNull();
      expect(screen.getByRole("status").closest(".pointer-events-none")).not.toBeNull();
      fireEvent.click(button());
      expect(onPress).toHaveBeenCalledOnce();
    });

    it("does not announce the button or give it focus", () => {
      renderWithButton();

      expect(screen.getByRole("status")).not.toContainElement(button());
      expect(screen.getByRole("status")).toHaveTextContent(/^Successfully recorded Home Credit$/);
      expect(document.body).toHaveFocus();
    });

    it("says what it does in a tooltip", () => {
      renderWithButton();

      fireEvent.pointerEnter(button().parentElement as HTMLElement);

      expect(screen.getByRole("tooltip")).toHaveTextContent("Open loan");
    });

    it("disappears after 5 seconds, and moves focus to the page if the button had it", () => {
      renderWithButton();
      act(() => button().focus());

      act(() => vi.advanceTimersByTime(4_999));
      expect(button()).toHaveFocus();
      act(() => vi.advanceTimersByTime(1));

      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(screen.getByTestId("page")).toHaveFocus();
    });

    it("leaves focus alone if it was somewhere else", () => {
      renderWithButton();

      act(() => vi.advanceTimersByTime(5_000));

      expect(document.body).toHaveFocus();
    });
  });
});
