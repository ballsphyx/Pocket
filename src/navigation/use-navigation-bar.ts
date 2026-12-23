import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

/** The same width at which the layout changes, which is Tailwind's `md`. */
const WIDE_WINDOW = "(min-width: 48rem)";

/** In wide windows, `full` or `strip`. In narrow ones, `overPage` or `hidden`. */
export type NavigationBarForm = "full" | "strip" | "overPage" | "hidden";

/**
 * Decides which form of the navigation bar is shown.
 *
 * Attach `bar` and `button` to the bar and to the button that collapses it. When the bar disappears
 * while it has focus, focus moves to that button, so that keyboard users keep their place.
 */
export function useNavigationBar() {
  const [isWide, setIsWide] = useState(() => window.matchMedia(WIDE_WINDOW).matches);
  const [isExpandedInWide, setIsExpandedInWide] = useState(true);
  const [isOpenInNarrow, setIsOpenInNarrow] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  /** Focus has to be looked up first, because browsers take it away from what gets out of reach. */
  const keepFocusWhile = useCallback((change: () => void) => {
    const hadFocus = bar.current?.contains(document.activeElement);
    flushSync(change);
    if (hadFocus && bar.current?.hasAttribute("inert")) {
      button.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    const query = window.matchMedia(WIDE_WINDOW);
    function handleResize() {
      keepFocusWhile(() => {
        setIsWide(query.matches);
        setIsOpenInNarrow(false);
      });
    }
    query.addEventListener("change", handleResize);
    return () => query.removeEventListener("change", handleResize);
  }, [keepFocusWhile]);

  const isOverPage = !isWide && isOpenInNarrow;

  useEffect(() => {
    if (!isOverPage) {
      return;
    }
    const dismiss = () => keepFocusWhile(() => setIsOpenInNarrow(false));
    // Buttons outside the bar have their own effect on it, so only one of the two may happen
    const isOutside = ({ target }: MouseEvent) =>
      target instanceof Element && !bar.current?.contains(target) && !target.closest("button");

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        dismiss();
      }
    }
    function handleMouseDown(event: MouseEvent) {
      if (isOutside(event)) {
        // Keeps the focus where it is until the click, which then knows where it was
        event.preventDefault();
      }
    }
    function handleClick(event: MouseEvent) {
      if (isOutside(event)) {
        dismiss();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("click", handleClick);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("click", handleClick);
    };
  }, [isOverPage, keepFocusWhile]);

  const form: NavigationBarForm = isWide
    ? isExpandedInWide
      ? "full"
      : "strip"
    : isOpenInNarrow
      ? "overPage"
      : "hidden";

  return {
    form,
    isExpanded: form === "full" || form === "overPage",
    bar,
    button,
    toggle() {
      if (isWide) {
        setIsExpandedInWide(!isExpandedInWide);
      } else {
        setIsOpenInNarrow(!isOpenInNarrow);
      }
    },
    /** Closes the bar if it is over the page. The caller decides where focus goes. */
    close: () => setIsOpenInNarrow(false),
    /** Closes the bar if it is over the page. Focus inside it moves to its button. */
    closeAndKeepFocus: () => keepFocusWhile(() => setIsOpenInNarrow(false)),
  };
}
