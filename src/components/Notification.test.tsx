import { act, render, screen } from "@testing-library/react";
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
  });
});
