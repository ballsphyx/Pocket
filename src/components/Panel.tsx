import { type ReactNode, type Ref, useRef } from "react";
import { useOverflow } from "./use-overflow";

interface PanelProps {
  heading: string;
  /** A button beside the heading. */
  action?: ReactNode;
  /** Takes the place of both at the top. The heading then has to be in the content. */
  top?: ReactNode;
  /**
   * Lets Tab reach the content while it does not fit, so that the arrow keys can scroll it. Only for content
   * without controls, because Tab already scrolls to those.
   */
  hasScrollStop?: boolean;
  /** Lets code, but not Tab, move focus to the panel. */
  ref?: Ref<HTMLElement>;
  children: ReactNode;
}

/**
 * A part of a page, with its heading above the content. What is in it can follow its width with container
 * queries, because a panel can be narrow in a wide window.
 */
export function Panel({ heading, action, top, hasScrollStop = false, ref, children }: PanelProps) {
  const content = useRef<HTMLDivElement>(null);
  const isScrollStop = useOverflow(content) && hasScrollStop;
  const sideClasses = "px-3 @2xs:px-4 md:@md:px-6";

  return (
    <section
      ref={ref}
      aria-label={heading}
      tabIndex={ref ? -1 : undefined}
      className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-panel glass"
    >
      <div
        className={`flex min-h-18 items-center justify-between gap-4 border-b border-seam py-3 ${sideClasses}`}
      >
        {top ?? (
          <>
            {/* In a narrow panel, the heading wraps and not the button. Two lines of it still fit in the height */}
            <h2 className="text-lg leading-tight font-semibold">{heading}</h2>
            {action && <div className="shrink-0">{action}</div>}
          </>
        )}
      </div>
      {/* Where the page has a fixed height, only the content scrolls, so that the button above it
          stays in reach */}
      <div
        ref={content}
        {...(isScrollStop && { role: "group", "aria-label": `${heading}, scrollable`, tabIndex: 0 })}
        className={`min-h-0 flex-1 overflow-y-auto rounded-b-panel -outline-offset-2 ${sideClasses}`}
      >
        {children}
      </div>
    </section>
  );
}
