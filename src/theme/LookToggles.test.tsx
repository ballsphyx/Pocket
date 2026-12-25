import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LookToggles } from "./LookToggles";

const MESSAGE = "Not saved. It lasts until you close Pocket.";

function createToggles(props: Partial<Parameters<typeof LookToggles>[0]> = {}) {
  return (
    <LookToggles
      look={{ mode: "light", theme: "sakura" }}
      unsavedParts={[]}
      onSwitchMode={() => {}}
      onSwitchTheme={() => {}}
      {...props}
    />
  );
}

const modeToggle = () => screen.getByRole("button", { name: "Light Mode" });
const sakuraToggle = () => screen.getByRole("switch", { name: "Sakura Mode" });

describe("LookToggles", () => {
  it("has the mode first, and each toggle asks only for its own part", async () => {
    const onSwitchMode = vi.fn();
    const onSwitchTheme = vi.fn();
    render(createToggles({ onSwitchMode, onSwitchTheme }));
    expect(modeToggle().compareDocumentPosition(sakuraToggle())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(sakuraToggle()).toBeChecked();

    await userEvent.click(modeToggle());
    expect(onSwitchMode).toHaveBeenCalledExactlyOnceWith("dark");
    expect(onSwitchTheme).not.toHaveBeenCalled();

    await userEvent.click(sakuraToggle());
    expect(onSwitchTheme).toHaveBeenCalledExactlyOnceWith("standard");
    expect(onSwitchMode).toHaveBeenCalledOnce();
  });

  it("says once, above both, that a choice was not saved, and at the toggles that it is about", () => {
    const { rerender } = render(createToggles());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    rerender(createToggles({ unsavedParts: ["mode"] }));
    const message = screen.getByRole("alert");
    expect(message).toHaveTextContent(MESSAGE);
    expect(message.closest(".sr-only")).toBeNull();
    expect(message.compareDocumentPosition(modeToggle())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(modeToggle()).toHaveAccessibleDescription(
      `This mode is on. Switches to Dark Mode. ${MESSAGE}`,
    );
    expect(sakuraToggle()).not.toHaveAccessibleDescription();

    rerender(createToggles({ unsavedParts: ["mode", "theme"] }));
    // The same element, so that screen readers do not announce it again
    expect(screen.getByRole("alert")).toBe(message);
    expect(sakuraToggle()).toHaveAccessibleDescription(MESSAGE);
    expect(sakuraToggle()).toHaveAccessibleName("Sakura Mode");

    rerender(createToggles());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    ["mode", modeToggle, sakuraToggle, "Light Mode (could not be saved)", "Sakura Mode"],
    ["theme", sakuraToggle, modeToggle, "Sakura Mode (could not be saved)", "Light Mode"],
  ] as const)(
    "marks in the strip that the %s was not saved",
    async (part, unsavedToggle, savedToggle, unsavedTooltip, savedTooltip) => {
      const { rerender } = render(createToggles({ unsavedParts: [part] }));
      const message = screen.getByRole("alert");
      expect(screen.queryByTestId("unsaved-mark")).not.toBeInTheDocument();

      rerender(createToggles({ unsavedParts: [part], isIconOnly: true }));

      expect(screen.getByRole("alert")).toBe(message);
      expect(message.closest(".sr-only")).not.toBeNull();
      const mark = within(unsavedToggle()).getByTestId("unsaved-mark");
      expect(mark.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(within(savedToggle()).queryByTestId("unsaved-mark")).not.toBeInTheDocument();
      await userEvent.hover(unsavedToggle());
      expect(screen.getByRole("tooltip")).toHaveTextContent(unsavedTooltip);
      await userEvent.unhover(unsavedToggle());
      await userEvent.hover(savedToggle());
      expect(screen.getByRole("tooltip").textContent).toBe(savedTooltip);
    },
  );
});
