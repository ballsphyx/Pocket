import { useId } from "react";
import type { Look, Mode, Theme } from "../api/types";
import { ErrorMessage } from "../components/ErrorMessage";
import { ModeToggle } from "./ModeToggle";
import { SakuraToggle } from "./SakuraToggle";

interface LookTogglesProps {
  look: Look;
  /** The parts of the look on screen that could not be saved. */
  unsavedParts: (keyof Look)[];
  /** Shows only the icons, and the rest in tooltips. */
  isIconOnly?: boolean;
  onSwitchMode: (mode: Mode) => void;
  onSwitchTheme: (theme: Theme) => void;
}

/** Both toggles for the look, with one message for whatever could not be saved. */
export function LookToggles({
  look,
  unsavedParts,
  isIconOnly = false,
  onSwitchMode,
  onSwitchTheme,
}: LookTogglesProps) {
  const messageId = useId();
  const isModeUnsaved = unsavedParts.includes("mode");
  const isThemeUnsaved = unsavedParts.includes("theme");

  return (
    <>
      {/* The same element in every form of the bar, so that screen readers announce it only once. A longer text would
          cover the buttons of the pages in the lowest window */}
      {unsavedParts.length > 0 && (
        <div id={messageId} className={isIconOnly ? "sr-only" : "mb-2"}>
          <ErrorMessage>Not saved. It lasts until you close Pocket.</ErrorMessage>
        </div>
      )}
      <ModeToggle
        mode={look.mode}
        isUnsaved={isModeUnsaved}
        isIconOnly={isIconOnly}
        messageId={isModeUnsaved ? messageId : undefined}
        onSwitchMode={onSwitchMode}
      />
      <SakuraToggle
        theme={look.theme}
        isUnsaved={isThemeUnsaved}
        isIconOnly={isIconOnly}
        messageId={isThemeUnsaved ? messageId : undefined}
        onSwitchTheme={onSwitchTheme}
      />
    </>
  );
}
