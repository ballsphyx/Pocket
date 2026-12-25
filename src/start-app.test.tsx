import { clearMocks } from "@tauri-apps/api/mocks";
import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockCommands } from "./api/mock-commands";
import type { Look } from "./api/types";
import { startApp } from "./start-app";
import { EMPTY_OVERVIEW } from "./test-helpers";

const markedLook = () => {
  const { mode, theme } = document.documentElement.dataset;
  return { mode, theme };
};
const sakuraToggle = () => screen.findByRole("switch", { name: "Sakura Mode" });
const modeToggle = (name: "Dark Mode" | "Light Mode") => screen.findByRole("button", { name });

let rootElement: HTMLElement;
let stop: (() => void) | undefined;

beforeEach(() => {
  delete document.documentElement.dataset.theme;
  // As mark-mode.js does before the app is loaded
  document.documentElement.dataset.mode = "dark";
  rootElement = document.body.appendChild(document.createElement("div"));
});
afterEach(() => {
  act(() => stop?.());
  rootElement.remove();
  clearMocks();
});

async function start() {
  await act(async () => {
    const root = await startApp(rootElement);
    stop = () => root.unmount();
  });
}

describe("startApp", () => {
  it("draws nothing and reads nothing else until the look is known", async () => {
    let answer: (look: Look) => void = () => {};
    const getLook = vi.fn(() => new Promise<Look>((resolve) => (answer = resolve)));
    const getOverview = vi.fn(() => EMPTY_OVERVIEW);
    const listCategories = vi.fn(() => ({ income: [], expense: [] }));
    mockCommands({
      get_look: getLook,
      get_overview: getOverview,
      list_categories: listCategories,
    });

    const started = start();
    await vi.waitFor(() => expect(getLook).toHaveBeenCalledOnce());
    expect(rootElement).toBeEmptyDOMElement();
    expect(markedLook()).toEqual({ mode: "dark", theme: undefined });
    expect(getOverview).not.toHaveBeenCalled();
    expect(listCategories).not.toHaveBeenCalled();

    // The page has its colors before there is anything to see in them
    const looksWhileDrawing: unknown[] = [];
    const observer = new MutationObserver(() => looksWhileDrawing.push(markedLook()));
    observer.observe(rootElement, { childList: true });
    answer({ mode: "light", theme: "sakura" });
    await started;
    observer.disconnect();

    expect(looksWhileDrawing[0]).toEqual({ mode: "light", theme: "sakura" });
    expect(await sakuraToggle()).toBeChecked();
    expect(await modeToggle("Light Mode")).toBeInTheDocument();
    expect(getOverview).toHaveBeenCalled();
  });

  it.each([
    { mode: "dark", theme: "standard" },
    { mode: "dark", theme: "sakura" },
    { mode: "light", theme: "standard" },
  ] as const)("starts $mode in the $theme theme with both toggles to match", async (look) => {
    mockCommands({ get_look: () => look });

    await start();

    expect(markedLook()).toEqual(look);
    expect((await sakuraToggle()).ariaChecked).toBe(String(look.theme === "sakura"));
    expect(await modeToggle(look.mode === "dark" ? "Dark Mode" : "Light Mode")).toBeInTheDocument();
  });

  it("starts dark in the standard theme when the look cannot be read, and then says what is wrong", async () => {
    const fail = () => {
      throw { kind: "storage", message: "Your saved entries could not be opened." };
    };
    mockCommands({ get_look: fail, get_overview: fail });

    await start();

    expect(markedLook()).toEqual({ mode: "dark", theme: "standard" });
    expect(await sakuraToggle()).not.toBeChecked();
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be opened");
  });
});
