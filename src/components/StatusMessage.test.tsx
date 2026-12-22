import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorMessage, StatusMessage } from "./StatusMessage";

describe("StatusMessage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is ready to announce before there is a message", () => {
    render(<StatusMessage message={null} />);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("announces a confirmation and shows it for at least 5 seconds", () => {
    render(<StatusMessage message={{ id: 1, text: "Expense saved." }} />);

    act(() => vi.advanceTimersByTime(5_000));
    expect(screen.getByRole("status")).toHaveTextContent("Expense saved.");

    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("shows the next message for its own full time", () => {
    const { rerender } = render(<StatusMessage message={{ id: 1, text: "First." }} />);
    act(() => vi.advanceTimersByTime(4_000));

    rerender(<StatusMessage message={{ id: 2, text: "Second." }} />);
    act(() => vi.advanceTimersByTime(5_000));

    expect(screen.getByRole("status")).toHaveTextContent("Second.");
    expect(screen.queryByText("First.")).not.toBeInTheDocument();
  });

  it("announces the same text again when it is a new message", () => {
    const { rerender } = render(<StatusMessage message={{ id: 1, text: "Saved." }} />);
    const firstAnnouncement = screen.getByText("Saved.");

    rerender(<StatusMessage message={{ id: 2, text: "Saved." }} />);

    // Screen readers announce a new element, but not one that stays the same
    expect(screen.getByText("Saved.")).not.toBe(firstAnnouncement);
  });
});

describe("ErrorMessage", () => {
  it("is announced at once", () => {
    render(<ErrorMessage>Not saved. Please try again.</ErrorMessage>);

    expect(screen.getByRole("alert")).toHaveTextContent("Not saved. Please try again.");
  });
});
