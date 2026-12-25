import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Red, green, and blue from 0 to 255, and opacity from 0 to 1. */
type Color = [red: number, green: number, blue: number, opacity: number];

const css = readFileSync("src/theme.css", "utf8");

/** Reads a theme color, written as #rrggbb or as `rgb(r g b / n%)`. */
function readColor(name: string): Color {
  const value = css.match(new RegExp(`--color-${name}: ([^;]+);`))?.[1] ?? "";
  const hex = value.match(/^#(..)(..)(..)$/);
  if (hex) {
    const [red = 0, green = 0, blue = 0] = hex.slice(1).map((part) => Number.parseInt(part, 16));
    return [red, green, blue, 1];
  }
  const parts = value.match(/^rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)$/);
  if (!parts) {
    throw new Error(`--color-${name} is missing or written differently: "${value}"`);
  }
  const [red = 0, green = 0, blue = 0, percent = 0] = parts.slice(1).map(Number);
  return [red, green, blue, percent / 100];
}

/** The color that is seen when see-through colors lie on a solid one, from bottom to top. */
function stack(...names: (string | Color)[]): Color {
  const [bottom, ...others] = names.map((name) =>
    typeof name === "string" ? readColor(name) : name,
  );
  if (!bottom) {
    throw new Error("There is nothing to stack");
  }
  return others.reduce<Color>((below, above) => {
    const mix = (index: 0 | 1 | 2) => above[index] * above[3] + below[index] * (1 - above[3]);
    return [mix(0), mix(1), mix(2), 1];
  }, bottom);
}

/** The contrast ratio that WCAG 2.1 defines. */
function calculateContrast(first: Color, second: Color): number {
  const [lighter = 0, darker = 0] = [first, second]
    .map(([red, green, blue]) => {
      const [r = 0, g = 0, b = 0] = [red, green, blue].map((part) => {
        const share = part / 255;
        return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

const WHITE: Color = [255, 255, 255, 1];

/** The lightest that each background can become, wherever it is on screen. */
const page = () => stack("canvas", "glow");
const panel = () => stack(page(), "glass-bright");
const bar = () => stack(page(), "side", "glass-bright");
/** A dialog can open above the solid white main button, and so can the bar in a narrow window. */
const dialog = () => stack(WHITE, "backdrop", "floating", "glass-bright");
/** A notification or tooltip can appear above the solid white main button, with nothing darkened in between. */
const notification = () => stack(WHITE, "notification", "glass-bright");
const SURFACES: [string, () => Color][] = [
  ["the page", page],
  ["a panel", panel],
  ["the navigation bar", bar],
  ["a dialog", dialog],
  ["a notification", notification],
];

describe("the theme", () => {
  it("uses colors only for meaning", () => {
    const MEANINGFUL = /^(income|danger)/;
    const names = [...css.matchAll(/--color-([a-z-]+): [#r]/g)].map(([, name = ""]) => name);
    expect(names.length).toBeGreaterThan(10);

    const tinted = names.filter((name) => {
      const [red, green, blue] = readColor(name);
      return red !== green || green !== blue;
    });

    expect(tinted.filter((name) => !MEANINGFUL.test(name))).toEqual([]);
  });

  describe.each(SURFACES)("on the lightest part of %s", (_, surface) => {
    it.each(["ink", "faded", "income", "danger"])("keeps %s text readable", (text) => {
      expect(calculateContrast(readColor(text), surface())).toBeGreaterThanOrEqual(4.5);
    });

    it("keeps text readable on controls, also while the pointer is over them", () => {
      for (const fill of ["control", "control-hover", "field", "danger-tint"]) {
        const background = stack(surface(), fill);
        expect(calculateContrast(readColor("ink"), background), fill).toBeGreaterThanOrEqual(4.5);
      }
    });

    it("keeps examples and hints inside fields readable", () => {
      const field = stack(surface(), "field");
      expect(calculateContrast(readColor("faded"), field)).toBeGreaterThanOrEqual(4.5);
    });

    it("shows where fields, the selected option, and the focus are", () => {
      const field = stack(surface(), "field");
      for (const background of [surface(), field]) {
        for (const mark of ["outline", "danger", "ink"]) {
          const contrast = calculateContrast(readColor(mark), background);
          expect(contrast, mark).toBeGreaterThanOrEqual(3);
        }
      }
    });
  });

  it("keeps everything on a card readable while it is pointed at", () => {
    // Its glass lies on the color that it gets then
    const card = stack(page(), "card-hover", "glass-bright");
    for (const text of ["ink", "faded", "danger"]) {
      expect(calculateContrast(readColor(text), card), text).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the icons of entries and accounts visible on their own glass", () => {
    const icon = stack(panel(), "glass-bright");
    for (const color of ["ink", "income", "danger"]) {
      expect(calculateContrast(readColor(color), icon), color).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps the filled part of a bar visible on its track", () => {
    for (const surface of [page, panel]) {
      const track = stack(surface(), "control-hover");
      for (const color of ["ink", "danger"]) {
        expect(calculateContrast(readColor(color), track), color).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("shows where a switch is, and whether it is on", () => {
    const off = stack(dialog(), "field");
    // Its edge and its knob
    expect(calculateContrast(readColor("outline"), dialog())).toBeGreaterThanOrEqual(3);
    expect(calculateContrast(readColor("outline"), off)).toBeGreaterThanOrEqual(3);
    expect(calculateContrast(readColor("ink"), dialog())).toBeGreaterThanOrEqual(3);
    expect(calculateContrast(readColor("canvas"), readColor("ink"))).toBeGreaterThanOrEqual(3);
    expect(calculateContrast(readColor("ink"), off)).toBeGreaterThanOrEqual(3);
  });

  it("keeps a choice that cannot be used recognizable", () => {
    const field = stack(dialog(), "field");
    const [red, green, blue] = readColor("faded");
    // ChoiceSwitch shows it at 60% opacity. WCAG has no limit for it, so this uses the one for controls
    const disabled = stack(field, [red, green, blue, 0.6]);
    expect(calculateContrast(disabled, field)).toBeGreaterThanOrEqual(3);
  });

  it("keeps text readable on solid buttons", () => {
    for (const fill of ["ink", "ink-hover"]) {
      expect(calculateContrast(readColor("canvas"), readColor(fill))).toBeGreaterThanOrEqual(4.5);
    }
    for (const fill of ["danger-solid", "danger-solid-hover"]) {
      expect(calculateContrast(WHITE, readColor(fill))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("moves things for 200 milliseconds, or not at all when less motion is asked for", () => {
    const [, sliding = ""] = css.match(/@utility sliding \{(.*?)\n\}/s) ?? [];

    expect(sliding.match(/[\d.]+m?s\b/g)).toEqual(["200ms"]);
    expect(sliding).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*transition: none;\s*\}/,
    );
    // There is only one transition for the whole app
    expect(css.match(/transition(-duration)?: [^;]*\d/g)).toHaveLength(1);
  });
});
