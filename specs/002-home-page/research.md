# Research: Home Page

No technical unknowns remain. These are the design choices, checked against the current code.

## 1. Data for the home page

- **Decision**: `get_overview` also returns `recentlyAdded`, the 10 entries added last. Both pages share
  its one result. The number 10 is set in Rust.
- **Rationale**: The existing list is ordered by date and time, and holds only the newest 100 at first. An
  entry just logged with an old date might not be in it, so the frontend cannot work this out itself.
  One result, read in one transaction, means that the pages can never disagree. It is already loaded
  again after every change, so the home page appears without waiting.
- **Alternatives considered**: A separate command (another request and loading state, and the pages could
  disagree); returning every entry for the frontend to sort (slow, and moves logic out of Rust).

## 1a. Knowing when an entry was added

- **Decision**: Order by `id`, highest first. No new column is stored.
- **Rationale**: The table uses `AUTOINCREMENT`, so every new entry gets a higher ID than all before it,
  deleted ones included, and an edit does not change it. This is exactly the order that FR-003 asks
  for. It works for entries that are already saved, and it is the primary key, so reading 10 is fast
  whatever the number of entries.
- **Alternatives considered**: A stored "added at" time (needs a migration, has no value for existing
  entries, and is wrong when the computer's clock is).

## 2. Moving between pages

- **Decision**: One piece of React state holds the current page, `home` or `incomeExpense`. It starts as
  `home`.
- **Rationale**: There are two pages, no addresses, and no browser back button.
- **Alternatives considered**: A router library (a dependency with nothing to do here).

## 3. Changing page while something is open

- **Decision**: Only the open page is kept in the app. The form and the delete question stay in the shared
  `Dialog`, which already puts everything behind it out of reach, the header and bar included.
- **Rationale**: Since the form became a dialog, users cannot leave the page with a half-filled form or
  during a save (FR-014). Nothing has to be kept or reported on another page. How many older entries are
  shown is already kept in `useOverview`, which belongs to the whole app.
- **Alternatives considered**: Keeping the Income/Expense page hidden in the background (needed only
  while the form was part of the page).

## 4. The navigation bar in wide and narrow windows

- **Decision**: One `<nav>` element in three forms.
  - **Full bar, wide windows** (from 48rem, 768 pixels): a glass panel beside the page, 14rem wide and as
    high as the window.
  - **Icon strip, wide windows**: the same panel at 4rem, showing only icons with tooltips.
  - **Narrow windows**: nothing until opened. Then the bar slides in and covers the whole window. It is
    solid, because the page would otherwise shine through behind its buttons. The page behind it is `inert`.
  - `matchMedia` with the same 48rem reports the window size. Two values are kept: whether the bar is
    expanded in wide windows (starts as yes) and whether it is open in narrow ones (starts as no, and
    returns to no when the window crosses that width).
- **Rationale**: At 768 pixels with the full bar, the list still gets about 480 pixels, so the page needs no
  layout of its own for each form of the bar.
- **Alternatives considered**: The shared `Dialog` for narrow windows. It puts everything else out of
  reach, including the button that must also close the bar (FR-019).

## 5. Animation

- **Decision**: One shared CSS transition of 200 milliseconds in `src/theme.css`. The bar and the page
  slide, in wide and in narrow windows. It is off when the system asks for less motion.
- **In wide windows**: The bar always has its full width, and the strip is the part that is still in the
  window. The page slides with it, and keeps the larger of its two widths until it stops. It is therefore
  laid out at most once each time, and not at all while the bar is toggled faster than it moves. Until it
  stops, its right edge can be outside the window.
- **Closing in narrow windows**: The bar becomes `inert` at once, so that it is out of reach of the keyboard
  and screen readers. It then slides out, and becomes `invisible` when the slide ends.
- **Rationale**: No library is needed, and a wrong or missing animation never affects the final state.
- **Alternatives considered**: Changing the width of the bar and the page in every frame (the first version;
  the whole page was laid out and drawn again each time, which took 50 to 500 milliseconds a frame in
  WebKitGTK and stuttered); an animation library (a dependency for one effect); `hidden` for the closed
  bar (it disappears at once, so the slide would not be seen).

## 6. Tooltips

- **Decision**: One new shared `Tooltip` component. It appears when its control is pointed at or has
  keyboard focus, stays while the pointer is on it, and Escape closes it. It uses the dark floating
  glass that notifications use. Controls get their name for screen readers from `aria-label` or their
  text, not from the tooltip.
- **Rationale**: The browser's own `title` tooltips do not appear on keyboard focus, are slow, and are drawn
  by each system in its own style, which breaks the "one look" rule. WCAG 2.1 (1.4.13) sets the other
  behavior. The dark glass is already tested over the lightest content.
- **Alternatives considered**: `title` attributes; a tooltip library (a dependency for one small part).

## 7. The top of the bar

- **Decision**: `NavigationBar` also holds the Pocket name and the button that collapses the bar, at its
  top, as in `Theme_Sample.jpeg`. The button is called "Navigation bar" for screen readers and reports its
  state with `aria-expanded`. Its tooltip says what it will do.
- **How**: Both are in a `<header>` that lies on the `<nav>` instead of inside it. In a narrow window, the
  bar slides away from under them, so they stay in reach and keep their place, in the upper corners, and focus.
- **Rationale**: The owner chose this after trying a separate header above the bar and the page. A screen
  reader name that also changed would announce the state twice.
- **Alternatives considered**: A header above both (the first version; the bar and page did not fill the
  window); a second name and button for narrow windows (focus would have to jump between the two).

## 8. Showing the current page

- **Decision**: The open page's button is solid white with a black icon and text, in the full bar and in
  the strip, with `aria-current="page"`. Each page has a level 1 heading that only screen readers get.
  It names the page area, which receives focus after a page change.
- **Rationale**: `Designs/design.md` requires the selected option to be solid white. The dark gray highlight
  in `Theme_Sample.jpeg` differs, and the rules win over the references. The hidden heading follows the
  user's choice of no visible page headings, and keeps the heading order correct.
- **The icon**: Two arrows, one in and one out, drawn like the arrows that already mark income and expenses.
- **The Pocket name**: It is the app's name, not an option in the bar, so it is never filled in. On the
  home page it has `aria-current="page"`.
- **Alternatives considered**: The gray highlight from the reference (breaks the rule).

## 9. Buttons

- **Decision**: Add three variants to the shared `Button`: `icon` (the shared glass control, square),
  `page` (for the bar and strip), and `brand` (for the Pocket name). Add the few attributes they need.
- **Rationale**: `Designs/design.md` requires reusing shared components. `Button` also handles a focus
  problem on macOS that new elements would have again.
- **Alternatives considered**: Separate button components (duplicates that behavior).

## 10. Entries without actions

- **Decision**: `EntryRow` and `EntryList` show "Edit" and "Delete" only when they are given those
  actions. The home page gives none.
- **Heading**: The home page's list is called "Recently added", which says how it is ordered (FR-003).
- **Notes**: On the home page, `EntryRow` shortens the note with Tailwind's built-in `line-clamp-2`. This
  only hides the rest from view, so screen readers still get the whole note (FR-004).
- **Revealed entries**: They stay revealed without extra work, because `useOverview` keeps their number for
  the whole app.
- **Rationale**: Apart from the note, entries look the same on both pages, as the design rules require, and
  the home page stays view-only (FR-005).
- **Alternatives considered**: A separate row for the home page (the two could drift apart); cutting
  the text itself at a number of characters (does not fit every width, and hides it from screen readers).
