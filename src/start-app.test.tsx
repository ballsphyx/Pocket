import { clearMocks } from "@tauri-apps/api/mocks";
import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockCommands } from "./api/mock-commands";
import type { Theme } from "./api/types";
import { startApp } from "./start-app";
import { EMPTY_OVERVIEW } from "./test-helpers";

const markedTheme = () => document.documentElement.dataset.theme;
const toggle = () => screen.findByRole("switch", { name: "Sakura Mode" });

let rootElement: HTMLElement;
let stop: (() => void) | undefined;

beforeEach(() => {
  delete document.documentElement.dataset.theme;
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
  it("draws nothing and reads nothing else until the theme is known", async () => {
    let answer: (theme: Theme) => void = () => {};
    const getTheme = vi.fn(() => new Promise<Theme>((resolve) => (answer = resolve)));
    const getOverview = vi.fn(() => EMPTY_OVERVIEW);
    const listCategories = vi.fn(() => ({ income: [], expense: [] }));
    mockCommands({
      get_theme: getTheme,
      get_overview: getOverview,
      list_categories: listCategories,
    });

    const started = start();
    await vi.waitFor(() => expect(getTheme).toHaveBeenCalledOnce());
    expect(rootElement).toBeEmptyDOMElement();
    expect(markedTheme()).toBeUndefined();
    expect(getOverview).not.toHaveBeenCalled();
    expect(listCategories).not.toHaveBeenCalled();

    // The page has its colors before there is anything to see in them
    const themesWhileDrawing: (string | undefined)[] = [];
    const observer = new MutationObserver(() => themesWhileDrawing.push(markedTheme()));
    observer.observe(rootElement, { childList: true });
    answer("sakura");
    await started;
    observer.disconnect();

    expect(themesWhileDrawing[0]).toBe("sakura");
    expect(await toggle()).toBeChecked();
    expect(getOverview).toHaveBeenCalled();
  });

  it("starts in the standard theme with the toggle off", async () => {
    mockCommands({ get_theme: () => "standard" });

    await start();

    expect(markedTheme()).toBe("standard");
    expect(await toggle()).not.toBeChecked();
  });

  it("starts in the standard theme when the choice cannot be read, and then says what is wrong", async () => {
    const fail = () => {
      throw { kind: "storage", message: "Your saved entries could not be opened." };
    };
    mockCommands({ get_theme: fail, get_overview: fail });

    await start();

    expect(markedTheme()).toBe("standard");
    expect(await toggle()).not.toBeChecked();
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be opened");
  });
});
