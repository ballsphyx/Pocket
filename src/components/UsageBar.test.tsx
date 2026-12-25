import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UsageBar } from "./UsageBar";

function renderBar(usedCentavos: number, ofCentavos: number) {
  const { container } = render(<UsageBar usedCentavos={usedCentavos} ofCentavos={ofCentavos} />);
  const track = container.firstElementChild as HTMLElement;
  return { track, filled: track.firstElementChild as HTMLElement };
}

describe("UsageBar", () => {
  it.each([
    [0, "0%"],
    [150_000, "25%"],
    [300_000, "50%"],
    [600_000, "100%"],
  ])("fills the part for %i of 600000 centavos, in white", (used, width) => {
    const { filled } = renderBar(used, 600_000);

    expect(filled).toHaveStyle({ width });
    expect(filled).toHaveClass("bg-accent");
    expect(filled).not.toHaveClass("bg-danger");
  });

  it.each([600_001, 1_200_000])("is full and red above it, at %i", (used) => {
    const { filled } = renderBar(used, 600_000);

    expect(filled).toHaveStyle({ width: "100%" });
    expect(filled).toHaveClass("bg-danger");
    expect(filled).not.toHaveClass("bg-accent");
  });

  it("is nothing for screen readers, because the amounts beside it say the same", () => {
    expect(renderBar(1, 2).track).toHaveAttribute("aria-hidden", "true");
  });
});
