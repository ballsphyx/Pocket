import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Red, green, and blue from 0 to 255, and opacity from 0 to 1. */
type Color = [red: number, green: number, blue: number, opacity: number];

const css = readFileSync("src/theme.css", "utf8");

interface Look {
  mode: "dark" | "light";
  theme: "standard" | "sakura";
}

const LOOKS: Look[] = [
  { mode: "dark", theme: "standard" },
  { mode: "dark", theme: "sakura" },
  { mode: "light", theme: "standard" },
  { mode: "light", theme: "sakura" },
];

/** The names and values of the colors that a part of the file sets. */
function listColors(part: RegExp): Map<string, string> {
  const [, block = ""] = css.match(part) ?? [];
  const colors = [...block.matchAll(/--color-([a-z-]+): ([^;]+);/g)];
  return new Map(colors.map(([, name = "", value = ""]) => [name, value]));
}

/** Each has only those that differ from the ones before it. The browser combines them in the same order. */
const DARK_STANDARD = listColors(/@theme \{(.*?)\n\}/s);
const DARK_SAKURA = listColors(/:root\[data-theme="sakura"\] \{(.*?)\n\s*\}/s);
const LIGHT_STANDARD = listColors(/:root\[data-mode="light"\] \{(.*?)\n\s*\}/s);
const LIGHT_SAKURA = listColors(/:root\[data-mode="light"\]\[data-theme="sakura"\] \{(.*?)\n\s*\}/s);

const NAMES = [...DARK_STANDARD.keys()].filter((name) => DARK_STANDARD.get(name) !== "initial");

/** Those that are the same in both themes in the dark mode. */
const SHARED_WHEN_DARK = [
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
/** The same in the light mode. */
const SHARED_WHEN_LIGHT = [
  "canvas",
  "glass-bright",
  "glass-dim",
  "glass-shine",
  "floating",
  "notification",
  "backdrop",
  "field",
  "income",
  "danger-tint",
  "on-danger",
];
/** Those that are the same in both modes. */
const SHARED_BY_MODES = ["danger-solid", "danger-solid-hover"];

/** Reads a color of a look, written as #rrggbb or as `rgb(r g b / n%)`. */
function readLookColor({ mode, theme }: Look, name: string): Color {
  const value =
    [
      mode === "light" && theme === "sakura" && LIGHT_SAKURA,
      mode === "light" && LIGHT_STANDARD,
      theme === "sakura" && DARK_SAKURA,
      DARK_STANDARD,
    ]
      .map((colors) => (colors ? colors.get(name) : undefined))
      .find((color) => color !== undefined) ?? "";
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
const BLACK: Color = [0, 0, 0, 1];
/** Colors with a meaning. */
const MEANINGFUL = /^(income|danger)/;

describe.each(["dark", "light"] as const)("the standard theme in the %s mode", (mode) => {
  const readColor = (name: string) => readLookColor({ mode, theme: "standard" }, name);

  it("uses colors only for meaning", () => {
    expect(NAMES.length).toBeGreaterThan(10);

    const tinted = NAMES.filter((name) => {
      const [red, green, blue] = readColor(name);
      return red !== green || green !== blue;
    });

    expect(tinted.filter((name) => !MEANINGFUL.test(name))).toEqual([]);
  });

  it("gives controls the same color as text", () => {
    expect(readColor("accent")).toEqual(readColor("ink"));
    const hovered = mode === "dark" ? [212, 212, 212, 1] : [64, 64, 64, 1];
    expect(readColor("accent-hover")).toEqual(hovered);
  });
});

describe.each(["dark", "light"] as const)("the Sakura theme in the %s mode", (mode) => {
  const readColor = (name: string) => readLookColor({ mode, theme: "sakura" }, name);
  const own = mode === "dark" ? DARK_SAKURA : LIGHT_SAKURA;

  it("has a value of its own for every color that is not the same in both themes", () => {
    const shared = mode === "dark" ? SHARED_WHEN_DARK : [...SHARED_WHEN_LIGHT, ...SHARED_BY_MODES];
    expect([...own.keys(), ...shared].toSorted()).toEqual(NAMES.toSorted());
  });

  it("is pink wherever it differs, except for the red with a meaning", () => {
    const names = [...own.keys()].filter((name) => !MEANINGFUL.test(name));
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

describe("the light mode", () => {
  it("has a value of its own for every color that is not the same in both modes", () => {
    expect([...LIGHT_STANDARD.keys(), ...SHARED_BY_MODES].toSorted()).toEqual(NAMES.toSorted());
  });

  it("asks the system for light parts too", () => {
    expect(css).toMatch(/:root\[data-mode="light"\] \{\s*color-scheme: light;/);
  });
});

describe("the background, before anything of a theme is drawn", () => {
  it.each(["dark", "light"] as const)("is the same for both themes in the %s mode", (mode) => {
    const [standard, sakura] = (["standard", "sakura"] as const).map((theme) =>
      readLookColor({ mode, theme }, "canvas"),
    );
    expect(standard).toEqual(sakura);
  });
});

describe("text on red buttons in the dark mode", () => {
  it.each(["standard", "sakura"] as const)("is as bright as main text in the %s theme", (theme) => {
    const look: Look = { mode: "dark", theme };
    expect(readLookColor(look, "on-danger")).toEqual(readLookColor(look, "ink"));
  });
});

describe.each(LOOKS)("the colors of the $theme theme in the $mode mode", (look) => {
  const readColor = (name: string) => readLookColor(look, name);

  /** Every mix of some backgrounds with layers on them. Where a layer has several names, it can be any of them. */
  const stack = (backgrounds: Color[], ...layers: (string | string[])[]) =>
    layers.reduce<Color[]>(
      (below, layer) =>
        below.flatMap((background) =>
          [layer].flat().map((name) => mixColors([background, readColor(name)])),
        ),
      backgrounds,
    );
  /** The contrast on the least favorable of some backgrounds. */
  const worstContrast = (color: string, backgrounds: Color[]) =>
    Math.min(...backgrounds.map((background) => calculateContrast(readColor(color), background)));

  // The lightest and the darkest that each background can become, wherever it is on screen
  const glass = ["glass-bright", "glass-dim"];
  const page = () => [readColor("canvas"), ...stack([readColor("canvas")], "glow")];
  const panel = () => stack(page(), glass);
  const bar = () => stack(page(), "side", glass);
  /** A dialog can open above a solid button of either color, and so can the bar in a narrow window. */
  const dialog = () => stack([WHITE, BLACK], "backdrop", "floating", glass);
  /** A notification or tooltip can appear above the same, with nothing in between. */
  const notification = () => stack([WHITE, BLACK], "notification", glass);
  const SURFACES: [string, () => Color[]][] = [
    ["the page", page],
    ["a panel", panel],
    ["the navigation bar", bar],
    ["a dialog", dialog],
    ["a notification", notification],
  ];

  it("has the background and the main text of its mode", () => {
    const [background, text] = [readColor("canvas"), readColor("ink")].map((color) => color.slice(0, 3));
    const [light = [], dark = []] = look.mode === "light" ? [background, text] : [text, background];
    expect(Math.min(...light)).toBeGreaterThanOrEqual(240);
    expect(Math.max(...dark)).toBeLessThanOrEqual(40);
  });

  describe.each(SURFACES)("on every part of %s", (_, surface) => {
    it.each(["ink", "faded", "income", "danger"])("keeps %s text readable", (text) => {
      expect(worstContrast(text, surface())).toBeGreaterThanOrEqual(4.5);
    });

    it("keeps text readable on controls, also while the pointer is over them", () => {
      for (const fill of ["control", "control-hover", "field", "danger-tint"]) {
        expect(worstContrast("ink", stack(surface(), fill)), fill).toBeGreaterThanOrEqual(4.5);
      }
    });

    it("keeps examples and hints inside fields readable", () => {
      expect(worstContrast("faded", stack(surface(), "field"))).toBeGreaterThanOrEqual(4.5);
    });

    it("shows where fields, the selected option, and the focus are", () => {
      const backgrounds = [...surface(), ...stack(surface(), "field")];
      for (const mark of ["outline", "danger", "accent"]) {
        expect(worstContrast(mark, backgrounds), mark).toBeGreaterThanOrEqual(3);
      }
    });
  });

  it("keeps everything on a card readable while it is pointed at", () => {
    // Its glass lies on the color that it gets then
    const card = stack(page(), "card-hover", glass);
    for (const text of ["ink", "faded", "danger"]) {
      expect(worstContrast(text, card), text).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the icons of entries and accounts visible on their own glass", () => {
    const icon = stack(panel(), glass);
    for (const color of ["ink", "income", "danger"]) {
      expect(worstContrast(color, icon), color).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps the filled part of a bar visible on its track", () => {
    const track = stack([...page(), ...panel()], "control-hover");
    for (const color of ["accent", "danger"]) {
      expect(worstContrast(color, track), color).toBeGreaterThanOrEqual(3);
    }
  });

  it("shows where a switch is, and whether it is on", () => {
    const off = stack(dialog(), "field");
    // Its edge and its knob
    expect(worstContrast("outline", [...dialog(), ...bar(), ...off])).toBeGreaterThanOrEqual(3);
    expect(worstContrast("accent", [...dialog(), ...bar(), ...off])).toBeGreaterThanOrEqual(3);
    expect(worstContrast("canvas", [readColor("accent")])).toBeGreaterThanOrEqual(3);
  });

  it("keeps a choice that cannot be used recognizable", () => {
    const [red, green, blue] = readColor("faded");
    for (const field of stack(dialog(), "field")) {
      // ChoiceSwitch shows it at 60% opacity. WCAG has no limit for it, so this uses the one for controls
      const disabled = mixColors([field, [red, green, blue, 0.6]]);
      expect(calculateContrast(disabled, field)).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps text readable on solid buttons", () => {
    const main = ["accent", "accent-hover"].map(readColor);
    expect(worstContrast("canvas", main)).toBeGreaterThanOrEqual(4.5);
    const red = ["danger-solid", "danger-solid-hover"].map(readColor);
    expect(worstContrast("on-danger", red)).toBeGreaterThanOrEqual(4.5);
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
  it("shows no light of any theme before the theme is known", () => {
    const [, body = ""] = css.match(/\n {2}body \{(.*?)\n {2}\}/s) ?? [];
    expect(body).toContain("bg-canvas");
    expect(body).not.toContain("glow");

    expect(css).toMatch(/:root\[data-theme\] body \{[^}]*var\(--color-glow\)/);
    expect(css.match(/var\(--color-glow\)/g)).toHaveLength(2);
  });
});
