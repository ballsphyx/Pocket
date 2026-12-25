import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { getTheme } from "./api/commands";
import { markPage } from "./theme/use-theme";

/**
 * Draws the app in the saved theme. Until that is known, the page is plain near-black, which both themes have, so
 * nobody sees the wrong one first. If it cannot be read, the app starts as usual and says itself what is wrong.
 */
export async function startApp(rootElement: HTMLElement) {
  const saved = await getTheme();
  const theme = saved.ok ? saved.value : "standard";
  markPage(theme);
  const root = createRoot(rootElement);
  root.render(
    <StrictMode>
      <App startTheme={theme} />
    </StrictMode>,
  );
  return root;
}
