# Feature Specification: Light Mode

**Feature Branch**: `009-light-mode`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "Another toggle for dark n light mode. The text should switch depending on the current mode as well. It should keep the current themes as well"

This builds on [Sakura Mode](../007-sakura-mode/spec.md) (007), and applies to every page.

In this document:

- The **mode** is dark or light. Pocket has only had the dark mode so far.
- The **theme** is the standard one or Sakura, as chosen with "Sakura Mode" (007).
- A **look** is a mode and a theme together. There are four:

| | Standard theme | Sakura theme |
|---|---|---|
| **Dark mode** | Black with white, as now | Black with pink, as now |
| **Light mode** | White with black (new) | White with pink (new) |

- The **mode toggle** is the new one. The **Sakura toggle** is the one from 007.
- The **full bar**, the **icon strip**, and the **open bar** are the forms of the navigation bar, as in 007.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Switch Between Dark and Light (Priority: P1)

A user works in a bright room and finds white text on black hard to read. At the bottom of the navigation bar, just above "Sakura Mode", a toggle says "Dark Mode". They
press it. The whole app gets a white background with black text at once, and the toggle now says "Light Mode". They press it again in the evening, and everything is as it was.

**Why this priority**: This is the feature. It is useful even before the choice is remembered or combined with Sakura Mode.

**Independent Test**: In a wide window with "Sakura Mode" off, press the mode toggle and open every page, a form, and a delete question. Confirm that all of them are light and
readable, and that the toggle says "Light Mode". Press it again and confirm that everything looks as it did before.

**Acceptance Scenarios**:

1. **Given** Pocket was just installed, **When** the user opens it in a wide window, **Then** it is dark, and the mode toggle is directly above "Sakura Mode" and says "Dark Mode".
2. **Given** the dark mode, **When** the user presses the mode toggle, **Then** the whole window becomes light at once, the toggle says "Light Mode" with another icon, and the same
   page stays open at the same scroll position.
3. **Given** the light mode, **When** the user opens any page, form, delete question, or notification, **Then** it has a light background with dark text, and nothing is left in the
   dark mode.
4. **Given** the light mode, **When** the user looks at income, an error, and a negative balance, **Then** income is still green, the other two are still red, and all of them are easy to
   read on the light background.
5. **Given** the light mode, **When** the user presses the mode toggle, **Then** everything looks exactly as it did before, and the toggle says "Dark Mode" again.
6. **Given** keyboard focus is on the mode toggle, **When** the user presses Space or Enter, **Then** the mode switches, focus stays on the toggle, and a screen reader says the new
   mode.

---

### User Story 2 - Combine It with Sakura Mode (Priority: P2)

A user who likes Sakura Mode wants it light. They turn on both, and Pocket is white and pink. Turning off either one changes only that.

**Why this priority**: The current themes have to stay, so the two choices must not get in each other's way. The light mode is already useful without this.

**Independent Test**: Go through all four looks with the two toggles, in different orders. Confirm that each toggle changes only its own part, and that both dark looks are exactly as they
were before this feature.

**Acceptance Scenarios**:

1. **Given** the dark mode with "Sakura Mode" on, **When** the user presses the mode toggle, **Then** the app is white and pink, and "Sakura Mode" is still on.
2. **Given** the light mode with "Sakura Mode" off, **When** the user turns on "Sakura Mode", **Then** the app is white and pink, and the mode toggle still says "Light Mode".
3. **Given** the light mode with "Sakura Mode" on, **When** the user turns off "Sakura Mode", **Then** the app is white and black.
4. **Given** the light mode with "Sakura Mode" on, **When** the user looks at an error and a negative balance, **Then** their red cannot be mistaken for the pink of the theme.
5. **Given** the dark mode, **When** the user compares either theme with the version before this feature, **Then** both look exactly the same, apart from the new toggle.

---

### User Story 3 - Keep My Mode (Priority: P3)

A user who chose the light mode closes Pocket. The next day it opens light, without a dark flash first, and with the theme they had.

**Why this priority**: Choosing again each time would be a chore, but the light mode can be used and tried without this.

**Independent Test**: For each of the four looks, choose it, close the app, and open it again. Confirm that it has that look from the first moment and that both toggles match it.

**Acceptance Scenarios**:

1. **Given** any of the four looks, **When** the user closes and reopens Pocket, **Then** it opens in that look, with both toggles to match, and never shows another look first.
2. **Given** a user with "Sakura Mode" on updates to the version with this feature, **When** they open it, **Then** it is black and pink as before, the mode toggle says "Dark Mode", and all of
   their data is unchanged.

---

### User Story 4 - Switch in Any Window (Priority: P4)

A user keeps the navigation bar collapsed to icons, or uses Pocket in a narrow window. They can still see which mode is on, and switch it.

**Why this priority**: The full bar is what most users see first, and it can always be expanded, so this is about comfort.

**Independent Test**: Collapse the bar in a wide window, point at the mode icon, and press it. Then make the window 360 by 480 pixels, open the bar, and use both toggles there. Confirm that
each press works and that everything in the bar can be reached.

**Acceptance Scenarios**:

1. **Given** the icon strip in the dark mode, **When** the user points at the mode icon or moves keyboard focus to it, **Then** a tooltip says "Dark Mode".
2. **Given** the icon strip, **When** the user presses that icon, **Then** the mode switches, the icon and its tooltip change with it, and the bar stays collapsed.
3. **Given** a window less than 768 pixels wide with the bar open, **When** the user presses the mode toggle, **Then** the mode switches and the bar stays open.
4. **Given** a window of 360 by 480 pixels with the bar open, **When** the user looks at the bar, **Then** every page button and both toggles can be reached, and none covers another.

### Edge Cases

- **Form or delete question open**: neither toggle can be used until it is closed, like the rest of the navigation bar (002 FR-014).
- **Notification showing while the mode switches**: it changes with everything else and stays for its full time.
- **Data still loading, or could not be loaded**: the toggle works, and the messages and "Try again" have the chosen look.
- **Choice cannot be saved**: the mode still switches, and stays until the app is closed. The user is told that Pocket could not remember it, in the same way as for Sakura Mode.
- **Neither the mode nor the theme can be saved**: the user sees one message, not two, and everything in the bar can still be reached at 360 by 480 pixels.
- **Saved mode is missing or cannot be read**: the app opens in the dark mode and works as usual.
- **Both toggles pressed quickly, one after the other**: the look always matches both, and the last choice of each is remembered.
- **App closed right after switching**: the last choice is remembered.
- **Window resized across 768 pixels**: the mode stays, and the toggle says the same in every form of the bar.
- **System asks for less transparency or less motion**: the light looks respect it exactly as the dark ones do.
- **System is set to light or dark**: Pocket does not follow it. Only the toggle decides.

## Requirements *(mandatory)*

### Functional Requirements

**The mode toggle**

- **FR-001**: The navigation bar MUST have a mode toggle at its bottom, directly above the Sakura toggle, on every page and in every form of the bar. The Sakura toggle MUST stay where it is.
- **FR-002**: The text of the mode toggle MUST name the mode that is on: "Dark Mode" while the app is dark, and "Light Mode" while it is light. It MUST change in the same moment as the look.
- **FR-003**: The toggle MUST have an icon that differs in shape between the two modes. The icon strip MUST show only that icon, with the text from FR-002 as its tooltip while it is pointed at or has
  keyboard focus.
- **FR-004**: The toggle MUST NOT contradict its own text in any way. It MUST NOT look or be announced as "off" while its text names the mode that is on. It MUST NOT look like the button of the open page.
- **FR-005**: Using the toggle MUST switch between the two modes and do nothing else. It MUST NOT change the theme, the page, its scroll position, what is shown on it, the form of the bar, or any saved entry,
  account, budget, or loan. It MUST NOT show a notification.
- **FR-006**: The toggle MUST be usable with the mouse and with the keyboard alone, with visible focus that stays on it afterwards. Screen readers MUST get which mode is on, and MUST say the new one after a switch.

**The light looks**

- **FR-007**: The light mode MUST have white or nearly white backgrounds, black or nearly black main text and amounts, and dimmer secondary text that is still clearly readable. The user's numbers MUST still stand out most.
- **FR-008**: In the light mode with the standard theme, main actions, selected options, and the open page's button MUST be solid black with white text, and everything without a meaning MUST be black, white, or a gray without a tint.
- **FR-009**: In the light mode with the Sakura theme, main actions, selected options, the open page's button, focus outlines, borders, and light effects MUST be pink or tinted with it, wherever the standard
  theme has black or gray.
- **FR-010**: The look MUST apply to everything that Pocket draws: every page, panel, form, question, notification, tooltip, message, and the navigation bar. No part may keep the colors of another look.
- **FR-011**: Colors with a meaning MUST keep it in all four looks: green for income, and red for everything that is red now. Their shades may differ, so that they stay readable. In both Sakura looks, red MUST be clearly different from
  pink. As before, color MUST NOT be the only sign of a meaning.
- **FR-012**: The surfaces MUST still look like glass in the light mode, and forms and questions MUST still stand out clearly from the page behind them.
- **FR-013**: Only colors may differ between the four looks. Layout, sizes, type, wording, and behavior MUST be the same, except for the text and icon of the mode toggle itself.
- **FR-014**: Both light looks MUST meet WCAG 2.1 level AA for contrast against the least favorable background that can appear behind a text or control, as the design rules demand of the dark ones.
- **FR-015**: Both dark looks MUST stay exactly as they were before this feature, apart from the new toggle.
- **FR-016**: The mode and the theme MUST be independent. Each toggle MUST change only its own part, and all four looks MUST be reachable from each other in at most two presses.
- **FR-017**: Switching MUST change the whole window at once, without an animation.

**Remembering the choice**

- **FR-018**: The mode MUST be remembered on the device after the app is closed, next to the theme. Without a choice, including after an update from an earlier version, the dark mode MUST be used. An update MUST keep the theme that was chosen before.
- **FR-019**: The app MUST open in the remembered look without showing another one first. A window that is still empty MUST already have the light background when the light mode is remembered.
- **FR-020**: When a choice of mode or theme cannot be saved, it MUST still apply until the app is closed, and the user MUST be told in words, which screen readers announce, that it could not be remembered. There MUST be only one such message at a
  time. When the mode cannot be read, the app MUST open in the dark mode. None of this may keep the user from using the rest of the app.

**General**

- **FR-021**: Both toggles and all four looks MUST be fully usable at every window width from 360 pixels and window height from 480 pixels up, without horizontal scrolling, clipping, or unintended overlap, and MUST work
  on Windows, macOS, and Linux.
- **FR-022**: The project's design rules MUST be amended before the light looks are built, because they demand near-black backgrounds and allow only the two dark themes. The amended rules MUST allow exactly these four looks and define their colors.
  Everything else in them MUST stay in force for all four.

### Changes to Earlier Features

All other rules of the earlier features still apply.

| Earlier rule | Now |
|---|---|
| 007 FR-001: the Sakura toggle is the only thing at the bottom of the bar | The mode toggle is directly above it (FR-001) |
| 007 FR-006 and FR-007: the Sakura theme has near-black backgrounds and nearly white text | Only in the dark mode. The light mode has the opposite (FR-007, FR-009). |
| 007 FR-012: the standard theme looks as it did before 007 | Only in the dark mode (FR-015) |
| 007 FR-014 to FR-016: the theme is remembered, and a message appears when it cannot be | The mode too, with one message for both (FR-018 to FR-020) |
| 002 FR-012: the open page's button is solid white with a black icon and text | In the light mode, it is solid black with a white icon and text (FR-008), or pink in the Sakura theme (FR-009) |
| Design rules, "Look" and "Themes": two themes, both with near-black backgrounds | Two themes, each in a dark and a light mode (FR-022) |

### Key Entities

- **Mode choice**: Whether Pocket is dark or light. There is one for the whole app on this device. It is dark until the user changes it, is independent of the theme choice of 007, and is not connected to any entry, account, budget, or loan.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 90% of people who have not used the feature can make Pocket light, and dark again, within 30 seconds and without help, and can say which mode is on from the toggle alone, measured with at least 10 people who are told
  only what to achieve.
- **SC-002**: In a wide window, the mode switches with one action from any page. In a narrow one, it takes two.
- **SC-003**: The whole window has the new look within 0.1 seconds of using either toggle, also with 10,000 entries.
- **SC-004**: In 100% of checks, the app opens in the mode and theme that were chosen last, and never shows another look first.
- **SC-005**: 100% of texts and controls on every page, form, question, and notification meet the contrast of WCAG 2.1 level AA in all four looks.
- **SC-006**: Everything that can be done in one look can be done in the other three, with the same results, and with no part in the colors of another look.
- **SC-007**: Starting the app takes no longer than the 2 seconds that earlier features allow, in all four looks.

## Assumptions

- "The text should switch depending on the current mode" means that the text of the toggle names the mode that is on, not the one that a press leads to. The text on the pages switches between white and black too, which any light mode needs to be readable.
- "Keep the current themes" means that the black and white look and Sakura Mode stay as they are, and that the light mode works with both of them.
- The dark mode stays the one that Pocket starts with, so that nothing changes for current users until they choose it.
- The mode toggle is above the Sakura toggle, so that the Sakura toggle does not move for people who know it.
- The exact shades are chosen during planning, within FR-007 to FR-014, and approved by the project owner with the amended design rules.
- Following the light or dark setting of the operating system, switching by time of day, more themes, and choosing colors are out of scope.
- The app's icon and what the operating system draws itself, such as the title bar of the window, are out of scope. Parts that it draws inside the page, such as a list of options or the pop-up of a calendar, should be light in the light mode
  wherever Pocket can ask for that.
- The request comes from the project owner, who also approves the change to the design rules (FR-022).
