# Proposed Change to the Design Rules

**Status**: Approved by the project owner on 2026-12-25

`Designs/design.md` demands near-black backgrounds. FR-022 needed that changed first. The text below is now in that file, and the constitution is version 1.14.0. Both dark looks already follow the changed rules, so
no existing code has to be brought into line.

**Reason**: The project owner asked for a light mode beside the dark one, which keeps both themes.

## Section "Look"

> One look applies to every screen, dialog, and component, on every operating system. It is modern, and its surfaces look like
> glass. It has two themes, one with neutral colors and one with pink, and each has a dark and a light mode.

## Section "Themes", renamed to "Themes and modes"

Proposed, in place of the whole section:

> - There MUST be exactly two themes: the standard theme, which is used until the user chooses, and the Sakura theme, which the user
>   turns on with "Sakura Mode". Each MUST have exactly two modes: dark, which is used until the user chooses, and light. Only their
>   colors may differ. A screen or component MUST NOT define a theme or mode of its own, or depend on which one is used. Only the
>   toggles that switch them may show which one is on.
> - The dark mode MUST have near-black backgrounds and nearly white main text. The light mode MUST have white or nearly white
>   backgrounds and nearly black main text.
> - In the standard theme, backgrounds, surfaces, borders, text, icons, and light effects MUST be neutral: black, white, or a
>   gray without any tint.
> - In the Sakura theme, they MUST be neutral, or pink or tinted with it. The user's numbers MUST stand out more than the controls.
> - Other colors MUST be used only for meaning: green for income, and red for errors, destructive
>   actions, negative balances, spending above a budget, and the amounts of expenses in notifications. They MUST NOT be
>   decoration, or the only sign of that meaning. In the Sakura theme, red MUST be clearly different from pink, and an automated
>   test MUST check this.
> - The main action and the selected option MUST be solid, in the strongest contrast to the background: in the dark mode, white or
>   pink with black text, and in the light mode, black or dark pink with white text. Other actions MUST be quieter.
>
> Rationale: keeping color for meaning makes that meaning clear. One accent color that never has a meaning does not change that.

## Other places

| Place | Change |
|---|---|
| "Glass", first rule | "a see-through white fill, or a pink one in the dark Sakura look, that fades across the surface, a thin border that stands out from it, and a brighter top edge" |
| "Glass", rule about contrast | "against the least favorable background that can appear behind the text or control: the lightest in the dark mode, and the darkest in the light mode" |
| "Where the rules are applied", `src/theme.css` | "The shared theme: the colors of both themes in both modes, type, corner sizes, and glass styles" |
| "Where the rules are applied", `src/theme.test.ts` | "Checks for neutral colors in the standard theme, a red that is not pink in the Sakura theme, and worst-case contrast, all in both modes" |

## Colors of the light mode

"Pink" is `rgb(200 20 120)` at the given strength. The dark colors stay as they are.

| Color | Used for | Standard | Sakura |
|---|---|---|---|
| `canvas` | Page background, and text on solid buttons | `#f7f7f7` | The same |
| `accent` | Main buttons, selected options, focus, switches, filled bars | `#171717` | `#b3127d` |
| `accent-hover` | Main buttons while pointed at | `#404040` | `#920d66` |
| `ink` | Main text | `#171717` | `#24101b` |
| `faded` | Secondary text | `#4a4a4a` | `#643a50` |
| `outline` | Borders of fields | `#737373` | `#a04f84` |
| `glow` | The two soft shades behind the glass | Black 7% | Pink 12% |
| `glass-bright`, `glass-dim` | The glass | White 85% and 55% | The same |
| `glass-edge` | Border of glass | Black 14% | Pink 24% |
| `glass-shine` | Top edge of glass | White 100% | The same |
| `shadow` | Below glass | Black 18% | `rgb(90 10 50)` 20% |
| `seam` | Dividers | Black 12% | Pink 18% |
| `control`, `control-hover` | Quiet buttons, and while pointed at | Black 5% and 10% | Pink 7% and 13% |
| `card-hover` | Cards while pointed at | Black 5% | Pink 5% |
| `side` | Shade of the navigation bar | Black 4% | Pink 4% |
| `field` | Inside of fields | White 70% | The same |
| `floating`, `notification` | Cover what is behind dialogs and notifications | White 80% and 88% | The same |
| `floating-solid` | Dialogs when less transparency is asked for | `#ffffff` | `#fff7fb` |
| `backdrop` | Over the page while a dialog is open | Black 35% | The same |
| `income` | Green text and marks | `#166534` | The same |
| `danger` | Red text and marks | `#b01919` | `#b81d00` |
| `danger-tint` | Behind errors | `rgb(200 30 30)` 8% | The same |
| `danger-solid`, `danger-solid-hover` | Red buttons | `#c62828`, `#a61f1f`, as in the dark mode | The same |
| `on-danger` (new) | Text on red buttons | `#ffffff` | The same |

In the dark mode, `on-danger` has the color of main text, `#fafafa` and `#fff5fa`, so those buttons stay as they are.

All pairs meet WCAG 2.1 AA on the least favorable background that they can have. The closest are in [research](../research.md#3-the-colors).
