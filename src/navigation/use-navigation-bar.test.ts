import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { setWindowWidth } from "../test-helpers";
import { useNavigationBar } from "./use-navigation-bar";

function startIn(width: number) {
  setWindowWidth(width);
  const { result } = renderHook(() => useNavigationBar());
  return {
    get form() {
      return result.current.form;
    },
    get isExpanded() {
      return result.current.isExpanded;
    },
    toggle: () => act(() => result.current.toggle()),
    close: () => act(() => result.current.close()),
  };
}

describe("useNavigationBar", () => {
  describe("in a wide window", () => {
    it("starts as the full bar", () => {
      const bar = startIn(768);

      expect(bar.form).toBe("full");
      expect(bar.isExpanded).toBe(true);
    });

    it("changes between the full bar and the icon strip", () => {
      const bar = startIn(1_000);

      bar.toggle();
      expect(bar.form).toBe("strip");
      expect(bar.isExpanded).toBe(false);

      bar.toggle();
      expect(bar.form).toBe("full");
    });

    it("stays as it is when a page is chosen", () => {
      const bar = startIn(1_000);

      bar.close();
      expect(bar.form).toBe("full");

      bar.toggle();
      bar.close();
      expect(bar.form).toBe("strip");
    });
  });

  describe("in a narrow window", () => {
    it("starts hidden", () => {
      const bar = startIn(767);

      expect(bar.form).toBe("hidden");
      expect(bar.isExpanded).toBe(false);
    });

    it("opens over the page, and closes with the button", () => {
      const bar = startIn(360);

      bar.toggle();
      expect(bar.form).toBe("overPage");
      expect(bar.isExpanded).toBe(true);

      bar.toggle();
      expect(bar.form).toBe("hidden");
    });

    it("closes when a page is chosen", () => {
      const bar = startIn(360);
      bar.toggle();

      bar.close();

      expect(bar.form).toBe("hidden");
    });
  });

  describe("when the window is resized", () => {
    it.each(["full", "strip"])("returns to the %s it was in a wide window", (form) => {
      const bar = startIn(1_000);
      if (form === "strip") {
        bar.toggle();
      }

      setWindowWidth(767);
      expect(bar.form).toBe("hidden");
      setWindowWidth(768);

      expect(bar.form).toBe(form);
    });

    it("forgets that it was open over the page", () => {
      const bar = startIn(360);
      bar.toggle();

      setWindowWidth(1_000);
      expect(bar.form).toBe("full");
      setWindowWidth(360);

      expect(bar.form).toBe("hidden");
    });

    it("keeps the choice for wide windows when the bar is used in a narrow one", () => {
      const bar = startIn(1_000);
      bar.toggle();
      setWindowWidth(360);
      bar.toggle();
      bar.toggle();

      setWindowWidth(1_000);

      expect(bar.form).toBe("strip");
    });

    it("stays open over the page while the window stays narrow", () => {
      const bar = startIn(360);
      bar.toggle();

      setWindowWidth(500);

      expect(bar.form).toBe("overPage");
    });
  });
});
