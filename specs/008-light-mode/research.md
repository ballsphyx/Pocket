# Research: Light Mode

No technical unknowns remain. The colors were calculated with the formulas of `src/theme.test.ts`. They were also looked at, and the bar was measured, with the built frontend and made-up data in a browser. The app itself was not
run for this, so what depends on the real window is marked as such.

## 1. How the look is switched

- **Decision**: The root element gets `data-mode="dark"` or `"light"` beside `data-theme`. `src/theme.css` has a set of values for the light mode, and another for the light mode with the Sakura theme. The dark sets do not change.
- **Rationale**: This is how the theme is already switched. Everything changes in one frame, and layout and behavior cannot differ (FR-013, FR-017).
- **Alternatives considered**: Four themes in one attribute (each toggle would have to know the other's choice); following `prefers-color-scheme` (the system would decide, and not the toggle).

## 2. Colors that a light look needs

- **Decision**: One new color, `on-danger`, for text on solid red buttons. All others keep their names.
- **Rationale**: Those buttons use the color of main text, which becomes black in the light mode. In the dark looks, `on-danger` has the same value as that text, so nothing changes there (FR-015).
- **What the system draws**, such as calendars and scroll bars, gets `color-scheme: light` with the light mode.

## 3. The colors

- **Decision**: The values in the [amendment](./contracts/design-rules.md#colors-of-the-light-mode).
- **Contrast**: In a light look, the least favorable background is the darkest one, such as a dialog above something black. All pairs that `theme.test.ts` checks pass there and on white. The closest are:

  | Pair | Standard | Sakura | Needed |
  |---|---|---|---|
  | A choice that cannot be used | 3.02 | 3.11 | 3 |
  | Red text on the page | 5.60 | 5.02 | 4.5 |
  | White text on a red button | 5.62 | 5.62 | 4.5 |
  | Green text on the page | 5.70 | 5.48 | 4.5 |

- **Red and pink**: Red `#b81d00` is at least 44 degrees in hue from every pink of the light Sakura look. The existing test requires 35.
- **Tried and rejected**: Red `#a83200`, which is further from pink but looked brown on screen. Lighter secondary text, `#525252`, which left a choice that cannot be used at 2.84. A bright pink like that of the dark look, on which white text cannot
  be read.

## 4. Opening in the right mode

- **Decision**: Rust reads the saved mode before it creates the window, and uses it three times: for the background and theme of the window itself, for a value that it gives to the page, and through `get_look` as before. A small script
  at the top of `index.html` marks the page with that value before anything is drawn.
- **Rationale**: So far, an empty window was near-black, which suited both themes. A light one needs the mode before the page can ask for it (FR-019).
- **Reading it early**: The file is opened only for reading, without creating, checking, or migrating it, and without waiting if it is locked. When there is no file, no such column, or any error, the mode is dark. That is also right for new users and for everyone who
  updates. A damaged or large file therefore cannot keep the window from appearing, which was the reason in 007 to not read before the window exists.
- **Why a script in the page**: Rust can run a script before a page loads, but in Chromium the page then has no root element that could be marked. This was tried. So that script only sets a value, and the one in the page uses it. It is a file of the app, so
  the content security policy stays as it is.
- **Tried**: In the real window on Linux, by the end-to-end tests. Not yet on Windows and macOS.
- **Alternatives considered**: Creating the window hidden and showing it when it is drawn (if the page failed to load, there would be no window at all); the present way (a dark flash each time).

## 5. While the app is open

- **Decision**: Switching the mode also tells Rust to change the background and theme of the window, with a command of its own that does not wait for saving. It is sent after the page has drawn its new colors.
- **Rationale**: The background shows at the edges while the window is resized. The theme decides about parts that the system draws, such as lists of options. When it changes, the page works out all its colors again. Sent at once, that came before the first drawing and made a switch with 200 entries take 76 to 106 ms, and up to 261 ms on a busy computer. Sent afterwards, it took 37 to 66 ms.
- **Alternatives considered**: Doing this as part of saving (it would wait for a save that is still running, and depend on its success).

## 6. Storing the choice

- **Decision**: A column `mode` in `preferences`, which is `dark` for every row that exists. `get_look` and `set_look` replace `get_theme` and `set_theme`, and handle both choices at once.
- **Rationale**: One row is written in one statement, so there is one order of saving and one message when it fails (FR-020). The queue of 007 is replaced: every choice is sent at once with a number, and Rust ignores one that is older than what is saved. A test with a busy database showed that the queue lost the second of two quick choices when the app was closed right after them. The change and the statement were tried in SQLite: a saved Sakura theme stays, and other
  values are refused.
- **Consequence**: What is saved is always the look on screen. If the saved look could not be read at the start, using one toggle also saves the other as it is shown.
- **Alternatives considered**: A command for each choice (two queues, two possible failures, and a mode without a theme when nothing was saved before).

## 7. Space for two toggles

- **Decision**: Both toggles are at the bottom without a gap, 40 pixels high each. The message becomes "Not saved. It lasts until you close Pocket." There is one, above both.
- **Rationale**: Measured between the last page button and the message, in pixels:

  | Window | Present message | New message |
  |---|---|---|
  | 360 by 480, open bar | 10 | 34 |
  | 768 by 480, full bar | -14 (covers a page button) | 10 |

- **Alternatives considered**: A bar that scrolls (hides either pages or toggles); smaller text (one-off style for one message).

## 8. The mode toggle

- **Decision**: A button named "Dark Mode" or "Light Mode", with a moon or a sun. At its right end is the same track as that of "Sakura Mode", but filled in both modes: the knob is at the left for dark and at the right for light.
- **Rationale**: A switch is either on or off, and "Dark Mode, off" would contradict the text (FR-004). Here, both ends are a mode, and neither looks off.
- **Screen readers**: The description says that this mode is on and which one a press leads to. After a switch, a hidden status message says the new mode, because not all of them read a name again when it changes.
- **Alternatives considered**: A switch that is always called "Light Mode" (the text would not change, which the user asked for); two buttons side by side (not a toggle, and no room in the strip).
