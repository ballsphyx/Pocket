import { useLayoutEffect, useRef, useState } from "react";
import { setTheme as saveTheme } from "../api/commands";
import type { Theme } from "../api/types";

/** Gives the whole page the colors of a theme, which theme.css has for this mark. */
export function markPage(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

/** The theme that is on screen, and how to switch it. It starts with the saved one, and saves every choice. */
export function useTheme(startTheme: Theme) {
  const [theme, setTheme] = useState(startTheme);
  /** Whether the theme on screen could not be saved. */
  const [isUnsaved, setIsUnsaved] = useState(false);
  const saving = useRef({ saved: startTheme, latest: startTheme, isRunning: false });

  // Before the browser draws, so that the toggle and all colors change in the same frame
  useLayoutEffect(() => markPage(theme), [theme]);

  /** One at a time, because Rust could finish two of them in the wrong order. */
  async function saveLatest() {
    const progress = saving.current;
    if (progress.isRunning) {
      return;
    }
    progress.isRunning = true;
    while (progress.latest !== progress.saved) {
      const sent = progress.latest;
      const result = await saveTheme(sent);
      if (result.ok) {
        progress.saved = sent;
      } else if (progress.latest === sent) {
        break;
      }
    }
    progress.isRunning = false;
    setIsUnsaved(progress.latest !== progress.saved);
  }

  function switchTheme(chosen: Theme) {
    setTheme(chosen);
    saving.current.latest = chosen;
    void saveLatest();
  }

  return { theme, isUnsaved, switchTheme };
}
