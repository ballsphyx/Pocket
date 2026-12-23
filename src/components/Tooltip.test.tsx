import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { Tooltip } from "./Tooltip";

function renderTooltip(text: string | null = "Go to home page") {
  render(
    <>
      <Tooltip text={text} side="below">
        <Button>Pocket</Button>
      </Tooltip>
      <Button>Other</Button>
    </>,
  );
  return screen.getByRole("button", { name: "Pocket" });
}

function queryTooltip() {
  return screen.queryByRole("tooltip");
}

describe("Tooltip", () => {
  it("is shown while its control is pointed at", async () => {
    const control = renderTooltip();
    expect(queryTooltip()).not.toBeInTheDocument();

    await userEvent.hover(control);
    expect(queryTooltip()).toHaveTextContent("Go to home page");

    await userEvent.unhover(control);
    expect(queryTooltip()).not.toBeInTheDocument();
  });

  it("stays while the pointer is on the tooltip itself", async () => {
    const control = renderTooltip();
    await userEvent.hover(control);
    const tooltip = screen.getByRole("tooltip");

    // Unlike browsers, user-event does not say where the pointer goes
    fireEvent.pointerOut(control, { relatedTarget: tooltip });
    fireEvent.pointerOver(tooltip, { relatedTarget: control });
    expect(queryTooltip()).toBeVisible();

    fireEvent.pointerOut(tooltip, {
      relatedTarget: screen.getByRole("button", { name: "Other" }),
    });
    expect(queryTooltip()).not.toBeInTheDocument();
  });

  it("is shown while its control has keyboard focus", async () => {
    const control = renderTooltip();

    await userEvent.tab();
    expect(control).toHaveFocus();
    expect(queryTooltip()).toBeVisible();

    await userEvent.tab();
    expect(queryTooltip()).not.toBeInTheDocument();
  });

  it("is not left behind by a click", async () => {
    const control = renderTooltip();
    // Browsers do not count focus from a click as visible, but jsdom counts all of it
    vi.spyOn(control, "matches").mockImplementation((selector) => selector !== ":focus-visible");

    await userEvent.click(control);
    await userEvent.unhover(control);

    expect(control).toHaveFocus();
    expect(queryTooltip()).not.toBeInTheDocument();
  });

  it("closes with Escape until the control is pointed at again", async () => {
    const control = renderTooltip();
    await userEvent.tab();
    await userEvent.hover(control);

    await userEvent.keyboard("{Escape}");
    expect(queryTooltip()).not.toBeInTheDocument();
    expect(control).toHaveFocus();

    await userEvent.unhover(control);
    await userEvent.hover(control);
    expect(queryTooltip()).toBeVisible();
  });

  it("lets Escape through to whatever else it closes", async () => {
    await userEvent.hover(renderTooltip());

    const wasLeftAlone = fireEvent.keyDown(document.body, { key: "Escape" });

    expect(wasLeftAlone).toBe(true);
  });

  it("is never the name of its control", async () => {
    const control = renderTooltip();
    await userEvent.hover(control);

    expect(control).toHaveAccessibleName("Pocket");
  });

  it("is not shown without a text", async () => {
    await userEvent.hover(renderTooltip(null));

    expect(queryTooltip()).not.toBeInTheDocument();
  });
});
