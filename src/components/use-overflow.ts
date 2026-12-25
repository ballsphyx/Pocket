import { type RefObject, useLayoutEffect, useState } from "react";

/** Whether the content of an element is higher than its space, also after either of them changes its size. */
export function useOverflow(area: RefObject<HTMLElement | null>): boolean {
  const [isOverflowing, setIsOverflowing] = useState(false);

  // After every render, because that can replace the elements inside
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) {
      return;
    }
    const measure = () => setIsOverflowing(element.scrollHeight > element.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    for (const observed of [element, ...element.children]) {
      observer.observe(observed);
    }
    return () => observer.disconnect();
  });

  return isOverflowing;
}
