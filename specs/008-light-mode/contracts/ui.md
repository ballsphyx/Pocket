# UI Contract: Light Mode

This adds to the UI contract of [007](../../007-sakura-mode/contracts/ui.md). The colors are in the [design rules](./design-rules.md).

## Layout

```text
Full bar               Icon strip     Open bar, narrow window
+--------------------+ +----+         +------------------------------+
| Pocket        [<]  | | P  |         | Pocket                  [<]  |
| [Home]             | | [>]|         | [Home]                       |
|  ...               | | ...|         |  ...                         |
|  Loans             | | L  |         |  Loans                       |
|                    | |    |         |                              |
| ( Dark Mode  (o-)  | | (  |         | ( Dark Mode             (o-) |
| * Sakura Mode (o-) | | *  |         | * Sakura Mode           (o-) |
+--------------------+ +----+         +------------------------------+
```

| Part | Rule |
|---|---|
| Mode toggle | Directly above the Sakura toggle, without a gap, and with the same height, icon position, and track |
| Sakura toggle | Exactly where it was |
| Message | One, above both toggles. In a window of 480 pixels in height, everything fits without scrolling, also with the message. |

## Components

| Component | Behavior |
|---|---|
| `LookToggles` | Both toggles, their one message, and what screen readers are told after a switch of the mode |
| `ModeToggle` | A button with its icon, text, track, and tooltip |
| `ToggleRow` | The row and track that both toggles share |

## Text

| Where | Dark mode | Light mode |
|---|---|---|
| Mode toggle, and its tooltip in the strip | Dark Mode | Light Mode |
| Tooltip in the strip when the mode could not be saved | Dark Mode (could not be saved) | Light Mode (could not be saved) |
| Description for screen readers | This mode is on. Switches to Light Mode. | This mode is on. Switches to Dark Mode. |
| Announced after a switch to it | Dark Mode is on | Light Mode is on |

| Where | Text |
|---|---|
| Any choice could not be saved, full and open bar | Not saved. It lasts until you close Pocket. |

The last one replaces the longer text of 007, which does not fit above two toggles.

## Behavior

| Action | Result |
|---|---|
| Press the mode toggle, or Space or Enter with focus on it | The other mode at once, with the same theme. The page, its scroll position, the form of the bar, and focus stay. |
| Press the Sakura toggle | The other theme at once, with the same mode |
| Use both quickly | The look follows each press. The last one is saved. |
| Saving fails | The look stays. The message appears. In the strip, the icon and tooltip of each choice that is not saved say so. Everything goes away when a later save works. |
| Start the app | A plain background in the saved mode, then the app in the saved look |

## States of the mode toggle

| Mode | Icon | Track in the full and open bar |
|---|---|---|
| Dark | Moon | Solid, with its knob at the left |
| Light | Sun with rays | Solid, with its knob at the right |

It is pointed at and focused like the Sakura toggle. Its background is never filled, so it does not look like the open page.

## Accessibility

| Element | What screen readers get |
|---|---|
| Mode toggle | A button with its text as the name, and the description above. It is not a switch, and never "off". |
| Its place | After the page buttons and before the Sakura toggle, also in the order of Tab |
| Icon, track, and tooltip | Nothing more than the name |
| Message | Announced once when it appears, and connected to each toggle whose choice is not saved |

## Design rules

How this feature meets the rules in [Designs/design.md](../../../Designs/design.md), once amended.

| Rule | In this feature | Check |
|---|---|---|
| Two themes, each in two modes | One list of colors with four sets of values. No component knows which one is used, except for the toggles. | `theme.test.ts` |
| Usable at all window sizes | Both toggles and the message fit at 360 by 480 and 768 by 480 pixels | `responsive.e2e.ts` |
| Shared theme and components | Both toggles share one row and track | Review |
| Most important content is most prominent | Numbers are nearly black, and secondary text is lighter | `theme.test.ts` and review |
| The selected option is solid | Black or dark pink with nearly white text | `theme.test.ts` and `accessibility.e2e.ts` |
| Color for meaning | Darker green and red, and a red that is clearly not pink | `theme.test.ts` |
| Readable glass | Every pair of colors on the darkest and lightest background, in all four looks | `theme.test.ts`, and axe on every page and dialog |
| Errors stay beside what they are about | The message is at the toggles until a save works | Component and integration tests |
