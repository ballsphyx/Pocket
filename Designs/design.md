# Pocket Design Rules

These are the rules for everything the user sees. The [constitution](../.specify/memory/constitution.md)
makes them binding: they have the same authority as its own principles, and they change only by its
amendment process.

## References

| Image | Reference for |
|---|---|
| [Theme_Sample.jpeg](./Theme_Sample.jpeg) | Color, type, and layout |
| [Glassy_Sample.jpeg](./Glassy_Sample.jpeg) | The glass effect only, not its blue tint |

Where a reference and these rules differ, these rules win.

## Look

One look applies to every screen, dialog, and component, on every operating system. It is modern, and
its surfaces look like glass. It has two themes, one with neutral colors and one with pink, and each has a dark and a
light mode.

Rationale: one strict look makes the app recognizable and lets the user's numbers stand out.

## Window sizes

- Every screen MUST remain usable at all supported window sizes, with no clipped content or
  unintended horizontal scrolling.

## Shared theme and components

- Colors, spacing, and typography MUST come from the shared Tailwind theme. One-off values require a
  stated reason.
- Existing shared components MUST be reused before new ones are created. The same kind of element
  MUST look and behave the same on every screen.

Rationale: shared building blocks keep the interface predictable for users and cheap to change.

## Hierarchy

- Every screen MUST show at a glance what matters most. More important content MUST be more prominent,
  through size, weight, brightness, position, and space.
- The user's content, such as balances and entries, MUST stand out more than the components around it,
  such as panels, navigation, and controls. The only exceptions are the main action and the selected
  option.
- Page headings, section headings, main text, and secondary text MUST each look clearly different, in
  that order of prominence. Heading levels in the code MUST follow the same order.
- Each form, dialog, or other group of actions MUST have at most one main action. The less important or
  less used an action is, the quieter it MUST look.
- Related items MUST be visibly grouped, by spacing or by a shared surface.

Rationale: clear levels of importance let users find their numbers and the next step without searching.

## Themes and modes

- There MUST be exactly two themes: the standard theme, which is used until the user chooses, and the Sakura
  theme, which the user turns on with "Sakura Mode". Each MUST have exactly two modes: dark, which is used until the
  user chooses, and light. Only their colors may differ. A screen or component MUST NOT define a theme or mode of its
  own, or depend on which one is used. Only the toggles that switch them may show which one is on.
- The dark mode MUST have near-black backgrounds and nearly white main text. The light mode MUST have white or nearly
  white backgrounds and nearly black main text.
- In the standard theme, backgrounds, surfaces, borders, text, icons, and light effects MUST be neutral: black,
  white, or a gray without any tint.
- In the Sakura theme, they MUST be neutral, or pink or tinted with it. The user's numbers MUST stand out more than
  the controls.
- Other colors MUST be used only for meaning: green for income, and red for errors, destructive
  actions, negative balances, spending above a budget, and the amounts of expenses in notifications. They MUST NOT be
  decoration, or the only sign of that meaning. In the Sakura theme, red MUST be clearly different from pink, and
  an automated test MUST check this.
- The main action and the selected option MUST be solid, in the strongest contrast to the background: in the dark
  mode, white or pink with black text, and in the light mode, black or dark pink with white text. Other actions MUST
  be quieter.

Rationale: keeping color for meaning makes that meaning clear. One accent color that never has a meaning does not
change that.

## Typography

- Text MUST use the one typeface in the shared theme, which MUST be included in the app so that it
  looks the same everywhere and works offline.

## Glass

- Panels, cards, dialogs, messages, and controls MUST use the shared glass styles in the Tailwind
  theme: a see-through white fill, or a pink one in the dark Sakura look, that fades across the surface, a thin
  border that stands out from it, and a brighter top edge. A component MUST NOT build its own version.
- Glass that appears over other content, such as a dialog, MUST also blur what is behind it.
- Glass MUST NOT make anything harder to read. Contrast MUST meet WCAG 2.1 AA against the least
  favorable background that can appear behind the text or control: the lightest in the dark mode, and the darkest in
  the light mode. An automated test MUST check this.
- When the system asks for less transparency, or cannot blur, glass over other content MUST become
  solid.

Rationale: see-through surfaces are readable only when their worst case is checked.

## Icon buttons

- "Edit", "Copy", and "Delete" in the rows of a list MUST be icons without text: a pencil, two overlapping sheets,
  and a trash can. They MUST look the same in every list.
- They MUST NOT have a visible border, underline, or fill of their own. This is an exception to the shared glass
  styles, because these buttons repeat in every row. While pointed at, they MUST get a light fill. With
  keyboard focus, they MUST have the same outline as every control.
- Every button that shows only an icon MUST have a name for screen readers that says what it does and, in a list,
  to which row. It MUST also show what it does in a tooltip while it is pointed at or has keyboard focus.

Rationale: quiet icons let the user's names and amounts stand out, and the tooltip keeps their meaning clear.

## Notifications

- Every message that confirms a finished action MUST be a notification: a small pop-up in the middle of
  the top of the window, just below the app's header, so that navigation stays visible. It MUST look and
  behave the same on every screen.
- It MUST say what happened, such as "Successfully logged". When it is about an entry, it MUST also show
  the entry's type and amount, with the amount in green for income and red for an expense. When it is about
  a transfer between accounts, it MUST show the amount in the normal text color, and both accounts. When it is
  about an account, it MUST show the account's name. When it is about a balance adjustment, it MUST show the
  difference with a plus or minus sign in the normal text color, and the account. When it is about a budget, it
  MUST show the budget's name. When it is about a loan, it MUST show only the loan's name and, as long as the
  loan exists, an icon button with a ">" that opens the loan's details.
- It MUST float over the page without moving it or blocking what is behind it, except for the button of a
  notification about a loan. It MUST disappear
  on its own after 5 seconds, or when the next one replaces it. Clicking MUST NOT close it.
- Screen readers MUST announce it, and it MUST NOT take focus.
- Errors MUST stay beside what they are about until they are dealt with, and MUST NOT disappear like a
  notification.

Rationale: one familiar place and form lets users see at a glance that their action worked, without
interrupting them.

## Where the rules are applied

| File | Contents |
|---|---|
| `src/theme.css` | The shared theme: the colors of both themes in both modes, type, corner sizes, and glass styles |
| `src/theme.test.ts` | Checks for neutral colors in the standard theme, a red that is not pink in the Sakura theme, and worst-case contrast, all in both modes |
| `src/components/` | Shared components |
| `tests/e2e/responsive.e2e.ts` | Checks at the supported window sizes |
| `tests/e2e/accessibility.e2e.ts` | Keyboard and automated WCAG 2.1 AA checks |
