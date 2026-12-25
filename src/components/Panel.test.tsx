import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Panel } from "./Panel";

/** jsdom has no layout, so every element gets these heights. */
function mockHeights(content: number, space: number) {
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(content);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(space);
}

function createPanel(props: Partial<Parameters<typeof Panel>[0]> = {}) {
  return (
    <Panel heading="Loans" hasScrollStop {...props}>
      <p>Home Credit</p>
    </Panel>
  );
}

function scrollStop() {
  return screen.queryByRole("group", { name: "Loans, scrollable" });
}

describe("Panel", () => {
  afterEach(() => vi.restoreAllMocks());

  it("can be reached with Tab to scroll it when its content does not fit", () => {
    mockHeights(300, 100);
    render(createPanel());

    expect(scrollStop()).toHaveAttribute("tabindex", "0");
    expect(scrollStop()).toHaveTextContent("Home Credit");
  });

  it("is no stop for Tab when everything fits, or when it was not asked for", () => {
    mockHeights(100, 100);
    const { rerender } = render(createPanel());
    expect(scrollStop()).not.toBeInTheDocument();

    mockHeights(300, 100);
    rerender(createPanel({ hasScrollStop: false }));
    expect(scrollStop()).not.toBeInTheDocument();
  });

  it("notices when its content no longer fits", () => {
    mockHeights(100, 100);
    const { rerender } = render(createPanel());
    mockHeights(300, 100);

    rerender(createPanel());

    expect(scrollStop()).toBeInTheDocument();
  });
});
