# Proposed Change to the Design Rules

**Status**: Approved by the project owner on 2026-12-25

`Designs/design.md` allows one theme with neutral colors. FR-018 needs that changed first. The text below is now in that file, and the
constitution is version 1.13.0: the rules grow, and everything that follows them now still does.

**Reason**: The project owner asked for a black and pink theme that users can turn on.

## Section "Look"

Now:

> One look applies to every screen, dialog, and component, on every operating system. It is modern,
> dark, and black and white, and its surfaces look like glass.

Proposed:

> One look applies to every screen, dialog, and component, on every operating system. It is modern and
> dark, and its surfaces look like glass. It has two themes: black and white, and black and pink.

## Section "Black and white", renamed to "Themes"

Proposed, in place of the whole section:

> - There MUST be exactly two themes: the standard theme, which is used until the user chooses, and the Sakura theme, which the user
>   turns on with "Sakura Mode". Only their colors may differ. A screen or component MUST NOT define a theme of its own, or
>   depend on which one is used.
> - Both MUST have near-black backgrounds.
> - In the standard theme, backgrounds, surfaces, borders, text, icons, and light effects MUST be neutral: black, white, or a
>   gray without any tint.
> - In the Sakura theme, they MUST be black, or pink or tinted with it. Main text MUST be nearly white, so that the user's
>   numbers stand out more than the controls.
> - Other colors MUST be used only for meaning: green for income, and red for errors, destructive
>   actions, negative balances, spending above a budget, and the amounts of expenses in notifications. They MUST NOT be
>   decoration, or the only sign of that meaning. In the Sakura theme, red MUST be clearly different from pink, and an automated
>   test MUST check this.
> - The main action and the selected option MUST be solid white with black text, or solid pink with black text in the Sakura
>   theme. Other actions MUST be quieter.
>
> Rationale: keeping color for meaning makes that meaning clear. One accent color that never has a meaning does not change that.

## Other places

| Place | Change |
|---|---|
| "Glass": "a see-through white fill" | "a see-through white fill, or a pink one in the Sakura theme" |
| "Where the rules are applied", `src/theme.css` | "The shared theme: the colors of both themes, type, corner sizes, and glass styles" |
| "Where the rules are applied", `src/theme.test.ts` | "Checks for neutral colors in the standard theme, a red that is not pink in the Sakura theme, and worst-case contrast in both" |

## Colors of the Sakura theme

"Pink light" is `rgb(255 150 200)` at the given strength.

| Color | Used for | Standard | Sakura |
|---|---|---|---|
| `canvas` | Page background, and text on solid buttons | `#0a0a0a` | The same |
| `accent` (new) | Main buttons, selected options, focus, switches, filled bars | `#fafafa` | `#ff8ac8` |
| `accent-hover` (was `ink-hover`) | Main buttons while pointed at | `#d4d4d4` | `#f26fb4` |
| `ink` | Main text | `#fafafa` | `#fff5fa` |
| `faded` | Secondary text | `#bcbcbc` | `#d9b3c8` |
| `outline` | Borders of fields | `#999999` | `#c08aa8` |
| `glow` | The two soft lights behind the glass | White 14% | Pink light 18% |
| `glass-bright` | Where light falls on glass | White 10% | Pink light 11% |
| `glass-dim` | The rest of the glass | White 3% | Pink light 3% |
| `glass-edge` | Border of glass | White 14% | Pink light 22% |
| `glass-shine` | Top edge of glass | White 28% | Pink light 40% |
| `seam` | Dividers | White 10% | Pink light 16% |
| `control` | Quiet buttons | White 7% | Pink light 8% |
| `control-hover` | Quiet buttons while pointed at | White 14% | Pink light 16% |
| `card-hover` | Cards while pointed at | White 4% | Pink light 4% |
| `floating-solid` | Dialogs when less transparency is asked for | `#1c1c1c` | `#21161c` |
| `danger` | Red text and marks | `#ffa0a0` | `#ff9070` |
| `income`, `danger-tint`, `danger-solid`, `danger-solid-hover` | Green, and red surfaces | As now | The same |
| `shadow`, `backdrop`, `side`, `field`, `floating`, `notification` | Darkening layers | As now | The same |

All pairs meet WCAG 2.1 AA on the lightest background that they can have. The closest are in [research](../research.md#4-the-colors).
