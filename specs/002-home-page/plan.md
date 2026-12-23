# Implementation Plan: Home Page

**Branch**: `002-home-page` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary

Add a home page that opens first and shows the Total Balance and the 10 most recently added entries.
Move the current screen to an Income/Expense page, reached from a navigation bar on the left. A button
collapses the bar to a strip of icons in wide windows, and opens it over the page in narrow ones. The
existing `get_overview` command also returns the recently added entries, so there are no new commands,
stored data, or libraries. The rest is frontend work. See [research.md](./research.md) for the
reasoning.

`Designs/design.md` is binding for every part. [contracts/ui.md](./contracts/ui.md#design-rules) says
how each of its rules is met and checked.

## Technical Context

**Language/Version**: TypeScript 7.1; Rust stable

**Primary Dependencies**: React 19, Tailwind CSS 4, Vite 8, Tauri 2.13, rusqlite 0.43.
Nothing is added.

**Storage**: SQLite, accessed only from Rust. No schema change.

**Testing**: Vitest 5 with React Testing Library, cargo test, WebdriverIO 10 with
`@wdio/tauri-service` 2.0

**Target Platform**: Windows, macOS, and Linux desktops

**Project Type**: Desktop app

**Performance Goals**: The home page shows its balance and list within 1 second of being opened from
another page, and within 2 seconds of starting an optimized build on the project owner's computer

**Constraints**: Works offline; usable from 360 pixels wide and 480 high; every rule in `Designs/design.md`

**Scale/Scope**: One user, 10,000 entries, two pages

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Checked against constitution v1.6.0, including the hierarchy and notification rules in
`Designs/design.md`.

| Principle | How the plan complies | Before research | After design |
|---|---|---|---|
| I. Safe Rust | The one new query needs no `unsafe` | Pass | Pass |
| II. Explicit Error Handling | The new query returns its errors with `?`, like the others; loading failures are shown on both pages, and saving failures in the open form | Pass | Pass |
| III. Borrow Before Owning | The query borrows the connection. Entries in both lists are read separately, not cloned. | Pass | Pass |
| IV. Descriptive Naming | Names state their purpose, such as `read_recently_added_entries`, `HomePage`, and `useNavigationBar` | Pass | Pass |
| V. Test-First | Each step below starts with failing tests | Pass | Pass |
| VI. Complete Test Coverage Levels | Unit tests for the Rust overview and for each new component and hook; integration tests that call `get_overview` and that run the whole React app with mocked commands; end-to-end tests for each story | Pass | Pass |
| VII. User Interface Design | Every rule in `Designs/design.md` is mapped to a decision and a check in the [UI contract](./contracts/ui.md#design-rules). Two exceptions are justified under Complexity Tracking. | Pass | Pass, with the exceptions |
| Technology Stack | Rust chooses and orders the entries and calculates the balance. React only shows them. | Pass | Pass |

Two exceptions, justified under Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/002-home-page/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── tauri-commands.md
│   └── ui.md
├── checklists/
│   ├── requirements.md
│   └── ux.md
└── tasks.md                     # Created by /speckit-tasks
```

### Source Code (repository root)

New and changed files only. Unit tests sit beside the files they cover.

```text
src/
├── App.tsx                      # Changed: navigation bar, current page; keeps dialogs and
│                                # notifications
├── App.test.tsx                 # Changed: existing tests open Income/Expense first; new ones added
├── test-setup.ts                # Changed: a stand-in for matchMedia, which jsdom lacks
├── test-helpers.ts              # Changed: sets the window width in tests
├── theme.css                    # Changed: the shared transition, and glass for the bar
├── theme.test.ts                # Changed: checks for the transition and new color pairs
├── api/
│   ├── types.ts                 # Changed: `recentlyAdded` in `Overview`
│   └── mock-commands.ts         # Changed: the same field in the default answer
├── components/
│   ├── Notification.tsx         # Changed: appears clear of the navigation
│   ├── Button.tsx               # Changed: variants for an icon, a page button, and the app name
│   └── Tooltip.tsx              # New: shown on pointing and on keyboard focus
├── navigation/
│   ├── NavigationBar.tsx        # New: full bar and icon strip, with the Pocket name, its own
│   │                            # button, and one page button
│   └── use-navigation-bar.ts    # New: which form of the bar is shown
├── home/
│   └── HomePage.tsx             # New: balance and recently added entries
└── entries/
    ├── IncomeExpensePage.tsx    # New: the current screen, moved out of App.tsx
    ├── EntriesSection.tsx       # New: heading, loading, failure, and list, shared by both pages
    ├── EntryList.tsx            # Changed: optional actions, own empty message
    ├── EntryRow.tsx             # Changed: optional actions, and an option to shorten the note
    └── BalanceCard.tsx          # Changed: used again; its label is no longer a heading

src-tauri/
├── src/entries/repository.rs    # Changed: `read_overview` also reads the recently added entries
└── tests/
    ├── recently_added.rs        # New: which entries are returned, and in what order
    └── large_history.rs         # Changed: also checks them with 10,000 entries

tests/fixtures/overview.json     # Changed: the same field, shared by Rust and TypeScript tests

tests/e2e/
├── home-page.e2e.ts             # New: Story 1, including the Total Balance after each kind of change
├── navigation.e2e.ts            # New: Stories 2 and 3
├── support/screen.ts            # Changed: helpers for opening pages and the bar
├── support/paths.ts             # Changed: can point to an optimized build, to measure the start
└── *.e2e.ts                     # Changed: open Income/Expense first; layout, accessibility, and
                                 # 10,000-entry checks also cover the home page and the bar

README.md                        # Changed: describes the home page and the bar
specs/001-log-income-expenses/   # Changed: contracts/ui.md and quickstart.md, where they no longer hold
```

`Designs/design.md` and the constitution (1.6.0) say that notifications appear just below the header, so
that navigation stays visible. In narrow windows, that is below the Pocket name. In wide ones, the bar is
beside the page, so they appear at the top, beside the bar.

**Structure Decision**: Keep the existing layout. Navigation and the home page get their own folders
beside `entries/`.

## Implementation Approach

Every step writes failing tests first, then the code. The app works after each step.

1. **Foundation**: Split the current screen into `IncomeExpensePage` and `EntriesSection` without
   changing what users see. All existing tests must still pass unchanged.
2. **Story 1, home page**: Return the recently added entries from Rust, with the shared example and
   types. Make entry actions optional and add `HomePage`. The app opens on it. Add the header, and the
   navigation bar in a form that is always shown: beside the page in wide windows and above it in
   narrow ones, so that Income/Expense stays reachable. Update the existing tests to open
   Income/Expense first. Bring headings in line with the hierarchy rules: each page gets a level 1
   heading for screen readers only, the Pocket name is no longer a heading, and "Total Balance"
   becomes a plain label for its amount.
3. **Story 2, moving between pages**: The solid white button for the open page, focus, the Pocket name's
   highlight, and the shared tooltip.
4. **Story 3, collapsing the bar**: The button, the icon strip in wide windows, opening over the page in
   narrow ones, Escape, pressing outside, and the animation.
5. **Final checks**: Layout at 360, 768, and 1000 pixels, and at 360 by 480, with every form of the bar,
   keyboard use, WCAG 2.1 AA, both time limits with 10,000 entries, every rule in `Designs/design.md`,
   and all three systems in CI.

Release all three stories together. Until Story 3, narrow windows show the bar above the page, which
FR-009 and FR-019 do not allow. That form is only for trying the app between stories.

## Risks

| Risk | Response |
|---|---|
| The two lists are ordered differently, which could look like a mistake | The home page's list is headed "Recently added" and shows each entry's own date and time |
| Existing tests assume that the app opens on the list | Change only how they reach the page, never what they expect. The exception is the app heading, which this feature changes on purpose. |
| Tooltips and notifications could cover each other or be cut off by the bar | Check their positions in end-to-end tests at 360 and 768 pixels |
| Animations make end-to-end tests unreliable | Wait for the final state, never for a fixed time |
| jsdom does not lay out pages or keep focus out of hidden or blocked content | Check these in end-to-end tests |
| The normal test build and CI computers are slower than what users get | Automatic tests only report the start time. The 2 seconds are checked with an optimized build on the project owner's computer, as described in [quickstart.md](./quickstart.md#start-time). |
| Measuring the start could touch the user's own entries, because a release build ignores the test data folder | Build with the `e2e` feature, in a separate folder, so that only test data is used. Never give that build to users. |
| End-to-end tests open windows on the user's desktop | Run them one at a time, as the current setup does |

## Complexity Tracking

| Exception | Why needed | Simpler compliant alternative rejected because |
|---|---|---|
| Notes are shortened to 2 lines on the home page but shown in full on Income/Expense. `Designs/design.md` says that the same kind of element must look the same on every screen. | The user decided this, so that a long note cannot push the other recent entries out of view | Showing notes in full on both pages lets one note of 500 characters fill most of a small window. Shortening them on both would leave no list where a note can be read in full. |
| Pages have no visible heading. `Designs/design.md` says that page headings must look clearly different from other text and be the most prominent. Screen readers still get a level 1 heading. | The user decided this. The solid white button shows which page is open, and each page's own content shows it when no bar is visible. | A visible heading on each page repeats what the bar shows, and takes space from the balance and entries, most of all in small windows. |
