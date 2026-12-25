import { clearMocks } from "@tauri-apps/api/mocks";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mockCommands } from "../api/mock-commands";
import type { Theme } from "../api/types";
import { useTheme } from "./use-theme";

const markedTheme = () => document.documentElement.dataset.theme;

/** Every theme that was sent to be saved, with the way to answer it. */
let saves: { theme: unknown; succeed: () => void; fail: () => void }[] = [];

const sentThemes = () => saves.map(({ theme }) => theme);

/** Answers the save that was sent last, and waits for what follows from it. */
async function answer(how: "succeed" | "fail") {
  await act(async () => saves.at(-1)?.[how]());
}

beforeEach(() => {
  saves = [];
  mockCommands({
    set_theme: ({ theme }) =>
      new Promise<null>((resolve, reject) => {
        saves.push({
          theme,
          succeed: () => resolve(null),
          fail: () => reject({ kind: "storage", message: "Your saved entries could not be opened." }),
        });
      }),
  });
});
afterEach(clearMocks);

/** Switches as fast as a user can, one theme after another. */
async function switchTo(result: { current: ReturnType<typeof useTheme> }, ...themes: Theme[]) {
  for (const theme of themes) {
    await act(async () => result.current.switchTheme(theme));
  }
}

describe("useTheme", () => {
  it.each(["standard", "sakura"] as const)("starts with the %s theme, and marks the page with it", (start) => {
    const { result } = renderHook(() => useTheme(start));

    expect(result.current.theme).toBe(start);
    expect(markedTheme()).toBe(start);
  });

  it("switches to the other theme and back at once, together with the mark", async () => {
    const { result } = renderHook(() => useTheme("standard"));

    // Nothing is saved yet, because no save is ever answered
    await switchTo(result, "sakura");
    expect(result.current.theme).toBe("sakura");
    expect(markedTheme()).toBe("sakura");

    await switchTo(result, "standard");
    expect(result.current.theme).toBe("standard");
    expect(markedTheme()).toBe("standard");
  });

  it("saves only what is chosen, and not the theme it starts with", async () => {
    const { result } = renderHook(() => useTheme("sakura"));
    expect(saves).toEqual([]);

    await switchTo(result, "standard");
    await answer("succeed");

    expect(sentThemes()).toEqual(["standard"]);
    expect(result.current.isUnsaved).toBe(false);
  });

  it("saves one choice at a time, and then only the latest", async () => {
    const { result } = renderHook(() => useTheme("standard"));

    await switchTo(result, "sakura", "standard", "sakura", "standard");
    expect(sentThemes()).toEqual(["sakura"]);

    await answer("succeed");
    expect(sentThemes()).toEqual(["sakura", "standard"]);

    await answer("succeed");
    expect(sentThemes()).toEqual(["sakura", "standard"]);
    expect(result.current.theme).toBe("standard");
  });

  it("saves nothing more when the latest choice is already saved", async () => {
    const { result } = renderHook(() => useTheme("standard"));

    await switchTo(result, "sakura", "standard", "sakura");
    await answer("succeed");

    expect(sentThemes()).toEqual(["sakura"]);
  });

  it("keeps a theme that could not be saved, and says so until a choice is saved", async () => {
    const { result } = renderHook(() => useTheme("standard"));

    await switchTo(result, "sakura");
    expect(result.current.isUnsaved).toBe(false);
    await answer("fail");
    expect(result.current).toMatchObject({ theme: "sakura", isUnsaved: true });
    expect(markedTheme()).toBe("sakura");
    // It is not tried again until the user chooses again
    expect(sentThemes()).toEqual(["sakura"]);

    // The other theme is still the saved one
    await switchTo(result, "standard");
    expect(result.current).toMatchObject({ theme: "standard", isUnsaved: false });
    expect(sentThemes()).toEqual(["sakura"]);

    await switchTo(result, "sakura");
    await answer("fail");
    await switchTo(result, "standard", "sakura");
    await answer("succeed");
    expect(result.current).toMatchObject({ theme: "sakura", isUnsaved: false });
  });

  it("says nothing about a failed save when the user has already gone back to the saved theme", async () => {
    const { result } = renderHook(() => useTheme("standard"));

    await switchTo(result, "sakura", "standard");
    await answer("fail");

    expect(result.current).toMatchObject({ theme: "standard", isUnsaved: false });
    expect(sentThemes()).toEqual(["sakura"]);
  });
});
