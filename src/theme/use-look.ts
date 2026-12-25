import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { setLook as saveLook, setWindowMode } from "../api/commands";
import type { Look, Mode, Theme } from "../api/types";

/** The look until another one is chosen. */
export const FIRST_LOOK: Look = { mode: "dark", theme: "standard" };

/** Gives the whole page the colors of a look, which theme.css has for these marks. */
export function markPage({ mode, theme }: Look) {
  document.documentElement.dataset.mode = mode;
  document.documentElement.dataset.theme = theme;
}

/** The parts in which two looks differ. */
function listDifferences(first: Look, second: Look): (keyof Look)[] {
  return (["mode", "theme"] as const).filter((part) => first[part] !== second[part]);
}

/** The look that is on screen, and how to switch each part. It starts with the saved one, and saves every choice. */
export function useLook(startLook: Look) {
  const [look, setLook] = useState(startLook);
  /** The parts of the look on screen that could not be saved. */
  const [unsavedParts, setUnsavedParts] = useState<(keyof Look)[]>([]);
  const saving = useRef({
    latest: startLook,
    saved: startLook,
    /** The number of the choice that is saved. */
    savedChoice: 0,
    /** Starts with the time, so that the numbers also go up when the page is loaded again. */
    lastChoice: Date.now(),
    runningCount: 0,
  });

  // Before the browser draws, so that the toggles and all colors change in the same frame
  useLayoutEffect(() => markPage(look), [look]);

  const { mode } = look;
  useEffect(() => {
    // The page works out all its colors again when the window changes, so its own new colors are drawn first
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        // If this fails, only what is around the page has the other mode
        void setWindowMode(mode);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [mode]);

  /** Does not wait for earlier saves, because closing the app would lose what was not sent yet. */
  async function save(chosen: Look) {
    const progress = saving.current;
    progress.lastChoice += 1;
    const choice = progress.lastChoice;
    progress.runningCount += 1;
    const result = await saveLook(chosen, choice);
    progress.runningCount -= 1;
    if (result.ok && choice > progress.savedChoice) {
      progress.saved = chosen;
      progress.savedChoice = choice;
    }
    if (progress.runningCount === 0) {
      setUnsavedParts(listDifferences(progress.latest, progress.saved));
    }
  }

  function switchPart(part: Partial<Look>) {
    // Not from `look`, which is only the latest one after the next drawing
    const chosen = { ...saving.current.latest, ...part };
    saving.current.latest = chosen;
    setLook(chosen);
    void save(chosen);
  }

  return {
    look,
    unsavedParts,
    switchMode: (chosen: Mode) => switchPart({ mode: chosen }),
    switchTheme: (chosen: Theme) => switchPart({ theme: chosen }),
  };
}
