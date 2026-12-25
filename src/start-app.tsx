import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { getLook } from "./api/commands";
import { FIRST_LOOK, markPage } from "./theme/use-look";

/**
 * Draws the app in the saved look. Until that is known, the page is a plain background in the mode that Rust read
 * before, which both themes have, so nobody sees the wrong one first. If the look cannot be read, the app starts as
 * usual and says itself what is wrong.
 */
export async function startApp(rootElement: HTMLElement) {
  const saved = await getLook();
  const look = saved.ok ? saved.value : FIRST_LOOK;
  markPage(look);
  const root = createRoot(rootElement);
  root.render(
    <StrictMode>
      <App startLook={look} />
    </StrictMode>,
  );
  return root;
}
