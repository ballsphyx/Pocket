import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Red, green, and blue from 0 to 255, and opacity from 0 to 1. */
type Color = [red: number, green: number, blue: number, opacity: number];

const css = readFileSync("src/theme.css", "utf8");

type Theme = "standard" | "sakura";

/** The names and values of the colors that a part of the file sets. */
function listColors(part: RegExp): Map<string, string> {
  const [, block = ""] = css.match(part) ?? [];
  const colors = [...block.matchAll(/--color-([a-z-]+): ([^;]+);/g)];
  return new Map(colors.map(([, name = "", value = ""]) => [name, value]));
}

const STANDARD = listColors(/@theme \{(.*?)\n\}/s);
/** Only those that differ from the standard theme. */
const SAKURA = listColors(/:root\[data-theme="sakura"\] \{(.*?)\n\s*\}/s);

/** Those that are the same in both themes. */
const SHARED = [
  "canvas",
  "shadow",
  "floating",
  "notification",
  "backdrop",
  "side",
  "field",
  "income",
  "danger-tint",
  "danger-solid",
  "danger-solid-hover",
];

/** Reads a color of a theme, written as #rrggbb or as `rgb(r g b / n%)`. */
function readThemeColor(theme: Theme, name: string): Color {
  const value = (theme === "sakura" ? SAKURA.get(name) : undefined) ?? STANDARD.get(name) ?? "";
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
function mixColors([bottom, ...others]: Color[]): Color {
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
        return toLinear(part);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

/** The share of light of a part of a color, from 0 to 1, without the curve that screens use. */
function toLinear(part: number): number {
  const share = part / 255;
  return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
}

/** The hue in degrees, in the color space OKLCH, where equal steps look about equally large. */
function calculateHue([red, green, blue]: Color): number {
  const [r, g, b] = [toLinear(red), toLinear(green), toLinear(blue)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const greenToRed = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const blueToYellow = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return (Math.atan2(blueToYellow, greenToRed) * 180) / Math.PI;
}

/** The distance between two hues on their circle, from 0 to 180 degrees. */
function compareHues(first: Color, second: Color): number {
  const difference = Math.abs(calculateHue(first) - calculateHue(second)) % 360;
  return Math.min(difference, 360 - difference);
}

const WHITE: Color = [255, 255, 255, 1];
/** Colors with a meaning. */
const MEANINGFUL = /^(income|danger)/;

describe("the standard theme", () => {
  it("uses colors only for meaning", () => {
    expect(STANDARD.size).toBeGreaterThan(10);

    const tinted = [...STANDARD.keys()].filter((name) => {
      const [red, green, blue] = readThemeColor("standard", name);
      return red !== green || green !== blue;
    });

    expect(tinted.filter((name) => !MEANINGFUL.test(name))).toEqual([]);
  });

  it("gives controls the same white as text", () => {
    const readColor = (name: string) => readThemeColor("standard", name);
    expect(readColor("accent")).toEqual(readColor("ink"));
    expect(readColor("accent-hover")).toEqual([212, 212, 212, 1]);
  });
});

describe("the Sakura theme", () => {
  const readColor = (name: string) => readThemeColor("sakura", name);

  it("has a value of its own for every color that is not the same in both", () => {
    const names = [...STANDARD.keys()].filter((name) => STANDARD.get(name) !== "initial");
    expect([...SAKURA.keys(), ...SHARED].toSorted()).toEqual(names.toSorted());
  });

  it("is pink wherever it differs, except for the red with a meaning", () => {
    const names = [...SAKURA.keys()].filter((name) => !MEANINGFUL.test(name));
    expect(names).toContain("accent");
    for (const name of names) {
      const [red, green, blue] = readColor(name);
      expect(red, name).toBeGreaterThan(blue);
      expect(blue, name).toBeGreaterThan(green);
    }
  });

  it("has a red that cannot be mistaken for its pink", () => {
    for (const name of ["accent", "accent-hover", "ink", "faded", "outline"]) {
      expect(compareHues(readColor("danger"), readColor(name)), name).toBeGreaterThanOrEqual(35);
    }
  });
});

describe.each(["standard", "sakura"] as const)("the colors of the %s theme", (theme) => {
  const readColor = (name: string) => readThemeColor(theme, name);
  const stack = (...colors: (string | Color)[]) =>
    mixColors(colors.map((color) => (typeof color === "string" ? readColor(color) : color)));

  /** The lightest that each background can become, wherever it is on screen. */
  const page = () => stack("canvas", "glow");
  const panel = () => stack(page(), "glass-bright");
  const bar = () => stack(page(), "side", "glass-bright");
  /** A dialog can open above the solid main button, and so can the bar in a narrow window. */
  const dialog = () => stack(WHITE, "backdrop", "floating", "glass-bright");
  /** A notification or tooltip can appear above the solid main button, with nothing darkened in between. */
  const notification = () => stack(WHITE, "notification", "glass-bright");
  const SURFACES: [string, () => Color][] = [
    ["the page", page],
    ["a panel", panel],
    ["the navigation bar", bar],
    ["a dialog", dialog],
    ["a notification", notification],
  ];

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
        for (const mark of ["outline", "danger", "accent"]) {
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
      for (const color of ["accent", "danger"]) {
        expect(calculateContrast(readColor(color), track), color).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("shows where a switch is, and whether it is on", () => {
    const off = stack(dialog(), "field");
    // Its edge and its knob
    expect(calculateContrast(readColor("outline"), dialog())).toBeGreaterThanOrEqual(3);
    expect(calculateContrast(readColor("outline"), bar())).toBeGreaterThanOrEqual(3);
    expect(calculateContrast(readColor("outline"), off)).toBeGreaterThanOrEqual(3);
    expect(calculateContrast(readColor("accent"), dialog())).toBeGreaterThanOrEqual(3);
    expect(calculateContrast(readColor("canvas"), readColor("accent"))).toBeGreaterThanOrEqual(3);
    expect(calculateContrast(readColor("accent"), off)).toBeGreaterThanOrEqual(3);
  });

  it("keeps a choice that cannot be used recognizable", () => {
    const field = stack(dialog(), "field");
    const [red, green, blue] = readColor("faded");
    // ChoiceSwitch shows it at 60% opacity. WCAG has no limit for it, so this uses the one for controls
    const disabled = stack(field, [red, green, blue, 0.6]);
    expect(calculateContrast(disabled, field)).toBeGreaterThanOrEqual(3);
  });

  it("keeps text readable on solid buttons", () => {
    for (const fill of ["accent", "accent-hover"]) {
      expect(calculateContrast(readColor("canvas"), readColor(fill))).toBeGreaterThanOrEqual(4.5);
    }
    for (const fill of ["danger-solid", "danger-solid-hover"]) {
      expect(calculateContrast(WHITE, readColor(fill))).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("movement", () => {
  it("moves things for 200 milliseconds, or not at all when less motion is asked for", () => {
    const [, sliding = ""] = css.match(/@utility sliding \{(.*?)\n\}/s) ?? [];

    expect(sliding.match(/[\d.]+m?s\b/g)).toEqual(["200ms"]);
    expect(sliding).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*transition: none;\s*\}/,
    );
    // There is only one transition for the whole app
    expect(css.match(/transition(-duration)?: [^;]*\d/g)).toHaveLength(1);
  });

  it("never fades from one color to another", () => {
    const moved = [...css.matchAll(/transition-property: ([^;]+);/g)].flatMap(([, names = ""]) =>
      names.split(", "),
    );
    expect(moved.toSorted()).toEqual(["margin-right", "translate", "translate", "visibility", "width"]);
  });
});

describe("the start of the app", () => {
  it("shows no light of either theme before the theme is known", () => {
    const [, body = ""] = css.match(/\n {2}body \{(.*?)\n {2}\}/s) ?? [];
    expect(body).toContain("bg-canvas");
    expect(body).not.toContain("glow");

    expect(css).toMatch(/:root\[data-theme\] body \{[^}]*var\(--color-glow\)/);
    expect(css.match(/var\(--color-glow\)/g)).toHaveLength(2);
  });
});
