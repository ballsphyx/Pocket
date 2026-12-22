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

## 3. Keeping a half-filled entry

- **Decision**: The Income/Expense page stays in place, hidden, while the home page is open. Only its
  form is kept. Its balance and list are removed until the page is shown again. The home page is
  removed when it is not open.
- **Rationale**: Date and time fields can be half filled, and only the browser's own fields know this
  ([001 research](../001-log-income-expenses/research.md#5-date-and-time-input)). Moving the values into
  React would lose it. Keeping the form also lets a running save finish. Removing the rest avoids
  updating hidden rows and having two balances on the page.
- **Effect**: A form that finishes saving while hidden cannot take focus, because browsers do not focus
  hidden fields.
- **Alternatives considered**: Moving the form's values into `App` (loses half-filled dates); keeping
  both pages complete (duplicate content).

## 4. A save that finishes after the user has left

- **Decision**: Confirmations already belong to the whole app, so they stay. If a save fails while
  another page is open, the app shows the shared error message at the bottom, saying that the entry was
  not saved and to open Income/Expense. It stays until the user opens that page or another save starts.
  The form keeps its own error and values.
- **Rationale**: The form's error is hidden with the form, and FR-015 requires that the user is told.
- **Alternatives considered**: Blocking navigation during a save (the user has to wait); showing the
  failure as a confirmation (an error would look different from every other error).

## 5. Columns that follow the page's width

- **Decision**: The form and list go side by side when the page itself is at least 45rem (720 pixels)
  wide. This uses a container query with a named width in the shared theme.
- **Rationale**: Today this depends on the window. At 768 pixels, a 224-pixel bar would leave about
  144 pixels for the list. With the bar hidden, 768 pixels still gives two columns, as now, even with a
  scrollbar. With it shown, two columns appear from about 960 pixels, which includes the 1000-pixel
  starting size.
- **Verified** (2026-12-23): Tailwind 4 builds the `@columns:` variant from `--container-columns`, and
  applies the shared glass styles by window width.
- **Alternatives considered**: A larger window breakpoint (loses the columns when the bar is hidden);
  separate classes for each state of the bar (more to keep in step).

## 6. The navigation bar in wide and narrow windows

- **Decision**: One `<nav>` element, always in the page, with `hidden` when it is not shown.
  - From 48rem (768 pixels), it is a glass panel beside the page.
  - Below that, it is floating glass over the page. The page behind it is darkened with the backdrop
    color that dialogs use, and is `inert`, so it cannot be used or reached.
  - `matchMedia` with the same 48rem reports the window size. Two values are kept: whether the bar is
    shown in wide windows (starts as yes) and whether it is open in narrow ones (starts as no, and
    returns to no when the size class changes).
- **Rationale**: `hidden` removes it from view, the keyboard, and screen readers together (FR-017). Two
  values give the resizing behavior in the spec.
- **Alternatives considered**: The shared `Dialog` for narrow windows. It puts everything else out of
  reach, including the button that must also close the bar (FR-019). Styles alone, without
  `matchMedia`, cannot close the bar or make the page inert.

## 7. The header and its button

- **Decision**: A header above both the bar and the page, outside the scrolling area, holds the button
  and then the Pocket name. The button keeps one name, "Navigation bar", and reports its state with
  `aria-expanded`.
- **Rationale**: The button stays in the same place in every state (FR-016) and in reach while the page
  scrolls. A name that also changed would make screen readers announce the state twice.
- **Alternatives considered**: The button inside the bar (it would move or disappear with the bar).

## 8. Showing the current page

- **Decision**: The current page's button is solid white with black text. Other page buttons have no
  fill. It also has `aria-current="page"`, and each page has its own main heading.
- **Rationale**: `Designs/design.md` requires the selected option to be solid white with black text. The
  dark gray highlight in `Theme_Sample.jpeg` differs, and the rules win over the references. The filled
  shape, its strong contrast in lightness, and the heading mean that color is not the only sign.
- **The Pocket name**: It is the app's name, not an option in the bar, so it is never filled in. On the
  home page it has `aria-current="page"` for screen readers.
- **Alternatives considered**: The gray highlight from the reference (breaks the rule).

## 9. Buttons

- **Decision**: Add three variants to the shared `Button`: `icon` (the shared glass control, square),
  `page` (for the bar), and `brand` (for the Pocket name). Add the few attributes they need.
- **Rationale**: `Designs/design.md` requires reusing shared components. `Button` also handles a focus
  problem on macOS that new elements would have again.
- **Alternatives considered**: Separate button components (duplicates that behavior).

## 10. Entries without actions

- **Decision**: `EntryRow` and `EntryList` show "Edit" and "Delete" only when they are given those
  actions. The home page gives none.
- **Heading**: The home page's list is called "Recently added", which says how it is ordered (FR-003).
- **Rationale**: Entries look the same on both pages, as FR-004 and the design rules require, and the
  home page stays view-only (FR-005).
- **Alternatives considered**: A separate row for the home page (the two could drift apart).
