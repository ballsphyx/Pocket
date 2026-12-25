# Feature Specification: Sakura Mode

**Feature Branch**: `008-sakura-mode`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "Add a toggle on the bottom of the sidebar that says "Sakura Mode" which will then switch the theme to black and pink theme."

This builds on the navigation bar of [Home Page](../002-home-page/spec.md) (002), and applies to every page added since.

In this document:

- The **sidebar** in the request is the navigation bar. It has three forms (002): the **full bar** and the **icon strip** in
  windows at least 768 pixels wide, and the **open bar**, which covers the whole window, in narrower ones.
- The **standard theme** is the black and white look that Pocket has now.
- The **Sakura theme** is the black and pink look that this feature adds.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Switch to Black and Pink (Priority: P1)

A user wants Pocket to look more like their own. At the bottom of the navigation bar, they turn on "Sakura Mode". The whole app
turns black and pink at once, and everything works as before. When they turn it off, the black and white look is back.

**Why this priority**: This is the feature. The other stories make it last and make it available in every window.

**Independent Test**: In a wide window, turn on "Sakura Mode" and open every page, a form, and a delete question. Confirm that all of
them are black and pink and readable. Turn it off and confirm that everything looks as it did before.

**Acceptance Scenarios**:

1. **Given** Pocket was just installed, **When** the user opens it in a wide window, **Then** it has the standard theme, and "Sakura Mode" is at the
   bottom of the navigation bar and off.
2. **Given** the standard theme, **When** the user turns on "Sakura Mode", **Then** the whole window becomes black and pink at once, the toggle is on,
   and the same page stays open at the same scroll position.
3. **Given** the Sakura theme, **When** the user opens any page, form, delete question, or notification, **Then** it is black and pink too, with nothing
   left in the standard theme.
4. **Given** the Sakura theme, **When** the user looks at income, an error, and a negative balance, **Then** income is still green, the other two are still red,
   and neither can be mistaken for the pink of the theme.
5. **Given** the Sakura theme, **When** the user turns off "Sakura Mode", **Then** everything looks exactly as it did before it was turned on.
6. **Given** keyboard focus is on the toggle, **When** the user presses Space or Enter, **Then** the theme switches, focus stays on the toggle, and a
   screen reader says whether "Sakura Mode" is on or off.

---

### User Story 2 - Keep My Theme (Priority: P2)

A user who turned on Sakura Mode closes Pocket. The next day, it opens in black and pink without them doing anything.

**Why this priority**: Having to choose the theme again each time would make it a chore. The theme can still be used and tried without this.

**Independent Test**: Turn on "Sakura Mode", close the app, and open it again. Confirm that it is black and pink from the first moment and
that the toggle is on. Do the same after turning it off.

**Acceptance Scenarios**:

1. **Given** "Sakura Mode" is on, **When** the user closes and reopens Pocket, **Then** it opens in the Sakura theme with the toggle on, without showing
   the standard theme first.
2. **Given** the user turned "Sakura Mode" on and off again, **When** they close and reopen Pocket, **Then** it opens in the standard theme.
3. **Given** a user with entries, accounts, budgets, and loans updates to the version with this feature, **When** they open it, **Then** it has the
   standard theme, and all of their data is unchanged.

---

### User Story 3 - Switch in Any Window (Priority: P3)

A user keeps the navigation bar collapsed to icons, or uses Pocket in a narrow window. They can still find and use "Sakura Mode" at the bottom of the bar.

**Why this priority**: The full bar is what most users see first, and it can always be expanded, so this is about comfort.

**Independent Test**: Collapse the bar in a wide window, point at the icon at its bottom, and press it. Then make the window 360 pixels
wide, open the bar, and use the toggle there. Confirm that the theme switches both times.

**Acceptance Scenarios**:

1. **Given** the icon strip, **When** the user points at the icon at its bottom or moves keyboard focus to it, **Then** a tooltip says "Sakura Mode".
2. **Given** the icon strip, **When** the user presses that icon, **Then** the theme switches and the bar stays collapsed.
3. **Given** a window less than 768 pixels wide with the bar open, **When** the user presses the toggle, **Then** the theme switches and the bar stays open,
   so that they see the result and can switch back.
4. **Given** a window of 360 by 480 pixels with the bar open, **When** the user looks at the bar, **Then** every page button and the toggle can be reached, and none
   covers another.

### Edge Cases

- **Form or delete question open**: the toggle cannot be used until it is closed, like the rest of the navigation bar (002 FR-014).
- **Notification showing while the theme switches**: it changes with everything else and stays for its full time.
- **Data still loading, or could not be loaded**: the toggle works, and the messages and "Try again" have the chosen theme.
- **Choice cannot be saved**: the theme still switches, and stays until the app is closed. The user is told that Pocket could not remember it.
- **Saved choice is missing or cannot be read**: the app opens in the standard theme and works as usual.
- **Toggle pressed several times quickly**: the theme always matches the toggle, and the last choice is the one that is remembered.
- **App closed right after switching**: the last choice is remembered.
- **Window resized across 768 pixels**: the theme stays, and the toggle has the same state in every form of the bar.
- **System asks for less transparency or less motion**: the Sakura theme respects it exactly as the standard one does.

## Requirements *(mandatory)*

### Functional Requirements

**The toggle**

- **FR-001**: The navigation bar MUST have a toggle named "Sakura Mode" at its bottom, on every page and in every form of the bar. It MUST be apart from the page
  buttons, which stay at the top.
  *(Changed by [008 FR-001](../008-light-mode/spec.md): the toggle for the light mode is directly above it.)*
- **FR-002**: The full bar and the open bar MUST show the words "Sakura Mode" and whether it is on or off. The icon strip MUST show only an icon, with a tooltip
  that says "Sakura Mode" while it is pointed at or has keyboard focus.
- **FR-003**: In every form of the bar, on and off MUST be distinguishable by more than color. The toggle MUST NOT look like the button of the open page.
- **FR-004**: Using the toggle MUST switch between the two themes and do nothing else. It MUST NOT change the page, its scroll position, what is shown on it, the form of
  the bar, or any saved entry, account, budget, or loan. It MUST NOT show a notification, because the change is its own confirmation.
- **FR-005**: The toggle MUST be usable with the mouse and with the keyboard alone, with visible focus that stays on it afterwards. Screen readers MUST get its name,
  that it is a switch, and whether it is on.

**The Sakura theme**

- **FR-006**: The Sakura theme MUST have near-black backgrounds. Main actions, selected options, the open page's button, focus outlines, borders, icons, and light effects MUST be pink or
  tinted with it, wherever the standard theme has white or gray.
  *(Changed by [008 FR-007 and FR-009](../008-light-mode/spec.md): only in the dark mode.)*
- **FR-007**: Main text and amounts in the Sakura theme MUST be white or a very pale pink, and secondary text a dimmer pink or gray, so that the user's numbers still stand out most.
  *(Changed by [008 FR-007](../008-light-mode/spec.md): only in the dark mode.)*
- **FR-008**: The theme MUST apply to everything that Pocket draws: every page, panel, form, question, notification, tooltip, message, and the navigation bar. No part may keep the colors of the other theme.
- **FR-009**: Colors with a meaning MUST keep it in both themes: green for income, and red for everything that is red now. In the Sakura theme, red MUST be clearly different from the pink,
  and as before, color MUST NOT be the only sign of a meaning.
- **FR-010**: Only colors may differ between the themes. Layout, sizes, type, wording, and behavior MUST be the same.
- **FR-011**: The Sakura theme MUST meet WCAG 2.1 level AA for contrast against the lightest background that can appear behind a text or control, as the design rules demand of the standard theme.
- **FR-012**: The standard theme MUST look exactly as it did before this feature, apart from the toggle.
  *(Changed by [008 FR-015](../008-light-mode/spec.md): only in the dark mode.)*
- **FR-013**: Switching MUST change the whole window at once, without an animation.

**Remembering the choice**

- **FR-014**: The choice MUST be remembered on the device after the app is closed. Without a choice, including after an update from an earlier version, the standard theme MUST be used.
  *(Changed by [008 FR-018](../008-light-mode/spec.md): the mode is remembered with it.)*
- **FR-015**: The app MUST open in the remembered theme without showing the other one first.
- **FR-016**: When the choice cannot be saved, the theme MUST still switch until the app is closed, and the user MUST be told in words, which screen readers announce, that it could not be remembered. When it cannot be read,
  the app MUST open in the standard theme. Neither may keep the user from using the rest of the app.
  *(Changed by [008 FR-020](../008-light-mode/spec.md): one message for the theme and the mode.)*

**General**

- **FR-017**: The toggle and the Sakura theme MUST be fully usable at every window width from 360 pixels and window height from 480 pixels up, without horizontal scrolling, clipping, or unintended overlap, and
  MUST work on Windows, macOS, and Linux.
- **FR-018**: The project's design rules MUST be amended before the theme is built, because they allow only one theme, with neutral colors. The amended rules MUST allow exactly these two themes and define
  the Sakura theme's colors. Everything else in them MUST stay in force for both.

### Changes to Earlier Features

All other rules of the earlier features still apply.

| Earlier rule | Now |
|---|---|
| 002 FR-010: the navigation bar contains only page buttons below its top | It also has the "Sakura Mode" toggle at its bottom (FR-001) |
| 002 FR-012: the open page's button is solid white with a black icon and text | In the Sakura theme, it is solid pink with a black icon and text (FR-006) |
| 002 FR-019: what closes the bar in a narrow window | Unchanged. The toggle is not a page, so it does not close the bar (FR-004). |
| 002 FR-023: in the navigation bar, only the open page's button is solid white | A toggle that is on may have a small solid part too (FR-003) |
| Design rules, "Look" and "Black and white": one black and white theme with neutral colors | Two themes, of which one is black and pink (FR-018) |

### Key Entities

- **Theme choice**: Whether Sakura Mode is on. There is one for the whole app on this device. It is off until the user turns it on, and is not connected to any entry, account, budget, or loan.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 90% of people who have not used the feature can make Pocket black and pink, and black and white again, within 30 seconds and without help, measured with at least 10 people who are told only
  what to achieve.
- **SC-002**: In a wide window, the theme switches with one action from any page. In a narrow one, it takes two.
- **SC-003**: The whole window has the new theme within 0.1 seconds of using the toggle, also with 10,000 entries.
- **SC-004**: In 100% of checks, the app opens in the theme that was chosen last, and never shows the other one first.
- **SC-005**: 100% of texts and controls on every page, form, question, and notification meet the contrast of WCAG 2.1 level AA in both themes.
- **SC-006**: Everything that can be done in the standard theme can be done in the Sakura theme, with the same results, and with no part in the colors of the other theme.
- **SC-007**: Starting the app takes no longer than the 2 seconds that earlier features allow, in both themes.

## Assumptions

- "Black and pink" means that black stays the background, and pink replaces white and gray as the color of controls and accents. It is not a light theme with a pink background.
- The exact shades of pink are chosen during planning, within FR-006 to FR-011, and approved by the project owner with the amended design rules.
- The choice is remembered, unlike the collapsed navigation bar (002 FR-018), because a theme is a lasting preference and users expect it to stay.
- Sakura Mode only changes colors. Falling petals, pictures, sounds, and other fonts are out of scope.
- Other themes, choosing colors, and following the theme of the operating system are out of scope.
- The app's icon and what the operating system draws itself, such as the title bar of the window and the pop-up of a calendar, are out of scope.
- The request comes from the project owner, who also approves the change to the design rules (FR-018).
