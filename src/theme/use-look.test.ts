import { clearMocks } from "@tauri-apps/api/mocks";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockCommands } from "../api/mock-commands";
import type { Look, Mode, Theme } from "../api/types";
import { useLook } from "./use-look";

const STANDARD_DARK: Look = { mode: "dark", theme: "standard" };
const SAKURA_DARK: Look = { mode: "dark", theme: "sakura" };
const STANDARD_LIGHT: Look = { mode: "light", theme: "standard" };
const SAKURA_LIGHT: Look = { mode: "light", theme: "sakura" };
const LOOKS = [STANDARD_DARK, SAKURA_DARK, STANDARD_LIGHT, SAKURA_LIGHT];

const markedLook = () => {
  const { mode, theme } = document.documentElement.dataset;
  return { mode, theme };
};

/** Every look that was sent to be saved, with the way to answer it. */
let saves: { look: unknown; choice: unknown; succeed: () => void; fail: () => void }[] = [];
/** Every mode that the window was given. */
let windowModes: unknown[] = [];

const sentLooks = () => saves.map(({ look }) => look);

/** Answers a save, by default the one that was sent last, and waits for what follows from it. */
async function answer(how: "succeed" | "fail", index = -1) {
  await act(async () => saves.at(index)?.[how]());
}

beforeEach(() => {
  saves = [];
  windowModes = [];
  mockCommands({
    set_look: ({ look, choice }) =>
      new Promise<null>((resolve, reject) => {
        saves.push({
          look,
          choice,
          succeed: () => resolve(null),
          fail: () => reject({ kind: "storage", message: "Your saved entries could not be opened." }),
        });
      }),
    set_window_mode: ({ mode }) => {
      windowModes.push(mode);
      return null;
    },
  });
});
afterEach(clearMocks);

/** Uses the toggles as fast as a user can, one after another. */
async function switchTo(result: { current: ReturnType<typeof useLook> }, ...choices: (Mode | Theme)[]) {
  for (const choice of choices) {
    await act(async () =>
      choice === "dark" || choice === "light"
        ? result.current.switchMode(choice)
        : result.current.switchTheme(choice),
    );
  }
}

describe("useLook", () => {
  it.each(LOOKS)("starts $mode in the $theme theme, and marks the page with both", (start) => {
    const { result } = renderHook(() => useLook(start));

    expect(result.current.look).toEqual(start);
    expect(markedLook()).toEqual(start);
    expect(saves).toEqual([]);
  });

  it("switches each part at once, and leaves the other as it is", async () => {
    const { result } = renderHook(() => useLook(STANDARD_DARK));

    // Nothing is saved yet, because no save is ever answered
    for (const [choice, expected] of [
      ["light", STANDARD_LIGHT],
      ["sakura", SAKURA_LIGHT],
      ["dark", SAKURA_DARK],
      ["standard", STANDARD_DARK],
      ["sakura", SAKURA_DARK],
      ["light", SAKURA_LIGHT],
      ["standard", STANDARD_LIGHT],
      ["dark", STANDARD_DARK],
    ] as const) {
      await switchTo(result, choice);
      expect(result.current.look).toEqual(expected);
      expect(markedLook()).toEqual(expected);
    }
  });

  it("gives the window a new mode only after the page is drawn, so that it does not hold that up", async () => {
    const { result } = renderHook(() => useLook(STANDARD_LIGHT));
    // The window may have opened in another mode, if the saved one could not be read before
    await vi.waitFor(() => expect(windowModes).toEqual(["light"]));

    await switchTo(result, "dark", "sakura");
    expect(markedLook()).toEqual(SAKURA_DARK);
    expect(windowModes).toEqual(["light"]);

    await vi.waitFor(() => expect(windowModes).toEqual(["light", "dark"]));
  });

  it("gives the window the last mode after quick switches", async () => {
    const { result } = renderHook(() => useLook(STANDARD_DARK));
    await vi.waitFor(() => expect(windowModes).toEqual(["dark"]));

    await switchTo(result, "light", "dark", "light");

    await vi.waitFor(() => expect(windowModes.at(-1)).toBe("light"));
  });

  it("switches also when the window cannot follow", async () => {
    mockCommands({
      set_look: () => null,
      set_window_mode: () => {
        throw { kind: "storage", message: "" };
      },
    });
    const { result } = renderHook(() => useLook(STANDARD_DARK));

    await switchTo(result, "light");

    expect(result.current).toMatchObject({ look: STANDARD_LIGHT, unsavedParts: [] });
  });

  // Closing the app right after a switch would lose what the page has not sent yet
  it("sends every look at once with a higher number, also while others are being saved", async () => {
    const { result } = renderHook(() => useLook(STANDARD_DARK));

    await switchTo(result, "light", "sakura", "dark");

    expect(sentLooks()).toEqual([STANDARD_LIGHT, SAKURA_LIGHT, SAKURA_DARK]);
    const [first, second, third] = saves.map(({ choice }) => choice as number) as [number, number, number];
    expect(second).toBeGreaterThan(first);
    expect(third).toBeGreaterThan(second);
  });

  it("goes on counting after the page is loaded again", async () => {
    const before = renderHook(() => useLook(STANDARD_DARK));
    await switchTo(before.result, "light", "dark");
    before.unmount();
    await new Promise((resolve) => setTimeout(resolve, 10));

    const after = renderHook(() => useLook(STANDARD_DARK));
    await switchTo(after.result, "light");

    expect(saves.at(-1)?.choice).toBeGreaterThan(saves.at(-2)?.choice as number);
  });

  it("goes by the newest look that was saved, in whatever order the answers come", async () => {
    const { result } = renderHook(() => useLook(STANDARD_DARK));

    await switchTo(result, "light", "sakura");
    await answer("succeed", 1);
    await answer("succeed", 0);
    expect(result.current).toMatchObject({ look: SAKURA_LIGHT, unsavedParts: [] });

    await switchTo(result, "dark", "standard");
    await answer("fail", 3);
    // The other one could still be saved
    expect(result.current.unsavedParts).toEqual([]);
    await answer("succeed", 2);
    expect(result.current).toMatchObject({ look: STANDARD_DARK, unsavedParts: ["theme"] });
  });

  it("keeps what could not be saved, and says which parts until they are saved", async () => {
    const { result } = renderHook(() => useLook(STANDARD_DARK));

    await switchTo(result, "light");
    expect(result.current.unsavedParts).toEqual([]);
    await answer("fail");
    expect(result.current).toMatchObject({ look: STANDARD_LIGHT, unsavedParts: ["mode"] });
    expect(markedLook()).toEqual(STANDARD_LIGHT);
    // It is not tried again until the user chooses again
    expect(sentLooks()).toHaveLength(1);

    await switchTo(result, "sakura");
    await answer("fail");
    expect(result.current).toMatchObject({ look: SAKURA_LIGHT, unsavedParts: ["mode", "theme"] });

    // Dark is still the saved mode
    await switchTo(result, "dark");
    await answer("fail");
    expect(result.current.unsavedParts).toEqual(["theme"]);

    await switchTo(result, "light");
    await answer("succeed");
    expect(sentLooks().at(-1)).toEqual(SAKURA_LIGHT);
    expect(result.current).toMatchObject({ look: SAKURA_LIGHT, unsavedParts: [] });
  });

  it("says nothing about a failed save when the user has already gone back to the saved look", async () => {
    const { result } = renderHook(() => useLook(STANDARD_DARK));

    await switchTo(result, "light", "dark");
    await answer("fail", 0);
    await answer("fail", 1);

    expect(result.current).toMatchObject({ look: STANDARD_DARK, unsavedParts: [] });
  });
});
