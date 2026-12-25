import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

const script = readFileSync("public/mark-mode.js", "utf8");
const page = readFileSync("index.html", "utf8");

const pocket = window as { POCKET_MODE?: string };

/** Runs the script in a page like index.html, after Rust has set the mode. */
function markWith(mode: string | undefined) {
  pocket.POCKET_MODE = mode;
  document.head.innerHTML = '<meta name="color-scheme" content="dark" />';
  new Function(script)();
  return {
    mark: document.documentElement.dataset.mode,
    colorScheme: document.querySelector("meta")?.content,
  };
}

afterEach(() => {
  delete pocket.POCKET_MODE;
  document.head.innerHTML = "";
});

describe("mark-mode.js", () => {
  it("gives the page the mode before the app is loaded, also for what the browser draws", () => {
    expect(markWith("light")).toEqual({ mark: "light", colorScheme: "light" });
    expect(markWith("dark")).toEqual({ mark: "dark", colorScheme: "dark" });
  });

  it("makes the page dark without a mode that it knows", () => {
    expect(markWith(undefined)).toEqual({ mark: "dark", colorScheme: "dark" });
    expect(markWith("pink")).toEqual({ mark: "dark", colorScheme: "dark" });
  });

  it("runs in the head, after the color scheme that it changes, and at once", () => {
    const [head = ""] = page.split("</head>");
    // Neither a module nor deferred, because those only run once the page is loaded
    const at = head.indexOf('<script src="/mark-mode.js"></script>');
    expect(at).toBeGreaterThan(head.indexOf('name="color-scheme"'));
  });
});
