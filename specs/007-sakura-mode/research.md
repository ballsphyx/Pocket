# Research: Sakura Mode

No technical unknowns remain. These are the design choices, checked against the current code. The colors were calculated with the formulas of `src/theme.test.ts`.

## 1. How the theme is switched

- **Decision**: The root element gets `data-theme="standard"` or `data-theme="sakura"`. `src/theme.css` overrides the values of the existing color variables for the second.
- **Rationale**: Every color in the app comes from these variables, and Tailwind's own colors are removed. A search found no color written in a component. One attribute therefore changes everything in one frame, and
  layout and behavior cannot differ (FR-010, FR-013).
- **Nothing fades**: The only transition in the app names the properties that it moves, and none of them is a color.
- **Alternatives considered**: Tailwind variants such as `sakura:bg-…` in each component (dozens of places, easy to miss one); a second style sheet (loads later, so the old theme would flash).

## 2. A color of its own for controls

- **Decision**: A new color `accent`, with `accent-hover` in place of `ink-hover`, for main buttons, the selected option, the open page, switches that are on, filled bars, the Pocket symbol, and focus. `ink` stays for text.
- **Rationale**: Now `ink` is both main text and main buttons. In the Sakura theme, buttons are pink but text has to stay nearly white, so that the user's numbers stand out most (FR-006, FR-007).
- **In the standard theme**, both have the same value, so nothing looks different (FR-012).
- **Alternatives considered**: Pink text everywhere (numbers would no longer stand out from controls).

## 3. Where the choice is stored

- **Decision**: A new SQLite table `preferences` with at most one row, read and written by Rust.
- **Rationale**: The constitution requires SQLite and that database access goes through Rust. The choice is then also in the user's data folder, which tests can replace.
- **Consequence**: One more migration step, so older versions cannot open the data afterwards. That is already so for the coming release, and its notes say it.
- **Alternatives considered**: The web view's `localStorage` (can be read at once, but is storage outside SQLite, and outside the data folder); a separate file (a second kind of storage for one word).

## 4. The colors

- **Decision**: The values in the [amendment](./contracts/design-rules.md#colors-of-the-sakura-theme). The background and the darkening layers are the same near-black in both themes.
- **Contrast**: On the lightest background that each can have, all pairs that `theme.test.ts` checks now pass. The closest are:

  | Pair | Contrast | Needed |
  |---|---|---|
  | Red text on a panel or dialog | 4.58 | 4.5 |
  | Field borders | 3.60 | 3 |
  | A choice that cannot be used | 3.75 | 3 |
  | Pink fill of a bar on its track | 3.95 | 3 |
  | Secondary text | 5.43 | 4.5 |
  | Pink as focus and selection | 4.70 | 3 |
  | Black text on a pink button | 9.17 | 4.5 |
  | Main text | 9.53 | 4.5 |

  The same calculation gives 4.63 as the closest text pair of the standard theme, so the two are about equally strict.
- **Red and pink**: The red of the standard theme, `#ffa0a0`, is close to pink: 32 degrees in hue (OKLCH) from that of buttons, and 30 while they are pointed at. The Sakura theme has `#ff9070`, which is 49 and 47 degrees from these, and
  more than 51 from every other pink. The test requires 35. Red still never is the only sign (FR-009).
- **Tried and rejected**: Lights at 20% and glass at 12% (red text had only 4.33, and field borders 2.97).

## 5. Opening in the right theme

- **Decision**: `start-app.tsx` asks Rust for the theme, marks the root element, and only then draws the app. The two soft lights of the page are drawn only when the root element is marked.
- **Rationale**: The window, the page, and both themes have the same background `#0a0a0a`. Until the answer comes, the user sees that color and nothing of either theme (FR-015).
- **When the answer is an error**: The standard theme. The app then starts as usual and shows its own message if the data cannot be opened (FR-016).
- **Alternatives considered**: Drawing the standard theme first (flashes); a script that Tauri adds before the page (Rust would have to open the database before the window exists, so a large or damaged one would show no window at all).

## 6. Saving in order

- **Decision**: The theme switches at once. Saving runs behind it, one command at a time. When the user switches again meanwhile, only the latest choice is sent next.
- **Rationale**: Commands with database access run in parallel in Rust, so two quick ones could finish in the wrong order.
- **Closing right after switching**: One save is one small row and takes a few milliseconds, but it waits for everything that is being read. Tests with a large history
  showed that closing the app meanwhile lost the choice. So before Pocket closes, it finishes all database work that was already asked for, which protects every other change too.

## 7. When saving fails

- **Decision**: The theme stays. A message is beside the toggle until a later choice is saved: as text above it in the full and the open bar. In the strip, the tooltip says it, which is visible because the user has just pressed the icon,
  and the icon has a mark until then. Screen readers announce it in every form.
- **Rationale**: The design rules want errors beside what they are about, and not in a notification that disappears. The strip has no room for a sentence, and a panel beside it would cover the page.

## 8. The toggle

- **Decision**: `ToggleSwitch` can have an icon and can show only that. `SakuraToggle` uses it with a cherry blossom drawn with lines. In the strip, the blossom is an outline when off and filled when on, without a background.
- **Rationale**: Shared components have to be reused. Outline and fill differ in shape and not only in color, and nothing in the strip but the open page has a solid background (FR-003).
- **Place**: At the bottom of the bar, in a container of its own. The page buttons move down in the strip to make room for the button above them, and the toggle must not move with them.
- **Focus**: The same element is used in every form, so focus stays when the bar changes.
