# UI Contract: Sakura Mode

> [008](../../008-light-mode/contracts/ui.md) changed this: another toggle is above "Sakura Mode", the message is shorter and is for both, and the theme also has a light mode.

This adds to the UI contract of [002](../../002-home-page/contracts/ui.md). The colors are in the [design rules](./design-rules.md).

## Layout

```text
Full bar               Icon strip     Open bar, narrow window
+--------------------+ +----+         +------------------------------+
| Pocket        [<]  | | P  |         | Pocket                  [<]  |
|                    | | [>]|         |                              |
| [Home]             | | H  |         | [Home]                       |
|  Income/Expense    | | I  |         |  Income/Expense              |
|  Accounts          | | A  |         |  Accounts                    |
|  Budget            | | B  |         |  Budget                      |
|  Loans             | | L  |         |  Loans                       |
|                    | |    |         |                              |
|                    | |    |         |                              |
| * Sakura Mode (o-) | | *  |         | * Sakura Mode           (o-) |
+--------------------+ +----+         +------------------------------+
```

| Part | Rule |
|---|---|
| Toggle | At the bottom of the bar, 0.75rem (12 pixels) from its edges, and as high as a page button. Its icon is in line with those of the pages. |
| Space above it | Whatever is left below the page buttons. In a window of 360 by 480 pixels, everything still fits without scrolling, also with the message. |
| Switch | At the right end of the toggle. The whole toggle can be pressed. |
| While the bar moves | The toggle slides with it like the page buttons, and does not move up or down |

## Components

| Component | Behavior |
|---|---|
| `SakuraToggle` | The toggle with its icon, tooltip, and message, in every form of the bar |
| `ToggleSwitch` | Can have an icon before its label, and can show only that. Without either, it is as before. |
| `NavigationBar` | Has the toggle below the page buttons. Using it does not close the open bar. |

## Text

| Where | Text |
|---|---|
| Toggle, and its tooltip in the strip | Sakura Mode |
| Choice could not be saved, full and open bar | This choice could not be saved. It lasts until you close Pocket. |
| Choice could not be saved, tooltip in the strip | Sakura Mode (could not be saved) |

There is no notification when the theme changes.

## Behavior

| Action | Result |
|---|---|
| Press the toggle, or Space or Enter with focus on it | The other theme at once. The page, its scroll position, the form of the bar, and focus stay. |
| Point at the toggle or focus it in the strip | Tooltip at its right side |
| Switch several times quickly | The theme follows each press. The last one is saved. |
| Saving fails | The theme stays. The message appears above the toggle, or in the tooltip with a mark on the icon, and goes away when a later choice is saved. |
| A form or question is open | The toggle is out of reach, like the rest of the bar |
| Start the app | Plain near-black until the saved theme is known, then the app in that theme |

## States of the toggle

| State | Full and open bar | Strip |
|---|---|---|
| Off | Outlined blossom, words, and the switch with its knob at the left | Outlined blossom |
| On | Filled blossom, words, and the solid pink switch with its knob at the right | Filled blossom |
| Pointed at | A light fill behind it | The same |
| Focus | The outline that every control has | The same |

Only the open page has a solid button in the bar. "On" never fills the background of the toggle.

## Accessibility

| Element | What screen readers get |
|---|---|
| Toggle | A switch named "Sakura Mode", on or off, in every form of the bar |
| Its place | In the navigation bar, after the page buttons, also in the order of Tab |
| Icon and tooltip | Nothing more than the name |
| Message | Announced when it appears, and connected to the toggle as its description |

## Design rules

How this feature meets the rules in [Designs/design.md](../../../Designs/design.md), as amended.

| Rule | In this feature | Check |
|---|---|---|
| Exactly two themes | One list of colors with two sets of values. No component knows which one is used. | `theme.test.ts` |
| Usable at all window sizes | The toggle and its message fit at 360 by 480 pixels | `responsive.e2e.ts`, in both themes |
| Shared theme and components | `ToggleSwitch`, `Tooltip`, and `LineIcon` are reused | Review |
| Most important content is most prominent | Text stays nearly white, and pink is for controls. The toggle is quieter than the open page. | `accessibility.e2e.ts` |
| The selected option is solid | White in the standard theme, pink in the Sakura theme, with black on it in both | `theme.test.ts` and `accessibility.e2e.ts` |
| Color for meaning | Green and red stay, with a red that is clearly not pink | `theme.test.ts` |
| Readable glass | Every pair of colors on the lightest background, in both themes | `theme.test.ts`, and axe on every page and dialog |
| Errors stay beside what they are about | The message is at the toggle until a choice is saved | Component and integration tests |
