# Research: Plan Budgets

No technical unknowns remain. These are the design choices, checked against the current code. Sums, tables, and date rules were tried
outside the app on made-up rows.

## 1. Storing budgets

- **Decision**: One table for budgets and one for planned expenses, with one row per budget and category. Entries get no link to a
  budget, and no calculated amount is stored.
- **Rationale**: An entry counts in every budget that includes its date (FR-017), so a link would need one row per pair and an update
  for every changed date. Calculated amounts cannot disagree with the entries. The database itself refuses the same category twice.
- **Trial**: Adding both tables took less than 1 millisecond and changed no entry. SQLite refused an end before the start, an income of
  zero, and a planned expense without a budget. Deleting a budget also deleted its planned expenses.
- **Alternatives considered**: Nine columns for the categories (a new category would change the table); the planned expenses as one JSON
  text (the database could not check them).

## 2. Calculating what is spent

- **Decision**: Read the entries once, as sums per day, type, and category, and add them up for each budget in Rust. Only the types
  `income` and `expense` are read, so transfers and balance adjustments never count (FR-016).
- **Rationale**: The trial had 10,000 entries over three years, 1,000 transfers, and 100 budgets.

  | Way | 100 budgets of a month | 100 budgets that cover everything |
  |---|---|---|
  | One query that joins budgets and entries | 19 ms | 943 ms |
  | The same with sums per day inside the query | 51 ms | 416 ms |
  | Only reading the sums per day (6,411 rows) | 11 ms | 10 ms |

  The first two gave the right amounts, the same as adding up every row by hand. But the first uses up the whole second of SC-006
  in its worst case. With the third, 100 budgets still need at most 641,100 comparisons in Rust, which the speed test has to confirm.
- **Alternatives considered**: Stored totals per budget (have to be right after every kind of change); one more index (makes
  every save slower for a case that a simpler read avoids).

## 3. One read for everything

- **Decision**: `get_overview` also returns the budgets, the presets, and the day for which all of it was made.
- **Rationale**: Every change already ends with reading the overview, and every page is drawn from it. Budgets are therefore up to date
  after every change to an entry (FR-033), come from the same point in time, and use the existing messages for loading and
  failure (FR-034).
- **Alternatives considered**: A `list_budgets` command (a second state that has to be loaded, retried, and kept in step).

## 4. Dates

- **Decision**: Rust decides about dates in one file: presets, number of days, status, days left, and the range of a copy. It is given
  today's date, so tests can choose it. Dates are stored as `YYYY-MM-DD`.
- **Rationale**: The constitution wants this logic in Rust. chrono has whole dates without a time zone, so daylight saving cannot add or
  remove a day.
- **Trial**: For each day from January 1, 2024 to December 31, 2028, all four presets started on the day with their full length, and a copy of
  each was exactly the preset from the day after it, except that the 1st to the 15th was followed by the rest of the month. February 16 to 28, 2027 gave March 1 to 15, and 10 days up to December 26 gave December 27 to January 5.
- **Months**: A month or year can start on any day. A copy of one is again a month or year, because the same number of days would slowly move
  its start. Custom dates that are exactly a month are treated the same.
- **Limits**: A copy that would end after December 31, 9999 has no dates (Edge Cases).

## 5. Showing days and totals while typing

- **Decision**: A command `preview_budget` takes what the form shows and returns the number of days, the total planned, and what is left to
  plan. The form calls it when it opens and after each change, and ignores answers that a newer request has overtaken. It does not use the
  database.
- **Rationale**: Reading amounts and counting days are rules that saving uses too. Having them only in Rust means that the form cannot show
  a total that differs from the saved one. The call stays on the computer, so the answer comes at once.
- **Unfinished values**: A planned amount that is empty or not valid yet is left out of the total. Without a valid expected income, only
  the total is shown.
- **Time**: Both have to follow within 0.1 seconds (SC-006), about the longest delay that people do not notice.
- **Alternatives considered**: The same calculations in TypeScript (a second copy of the rules, against the constitution); checking everything
  while typing (errors would appear before the user is done).

## 6. Presets and the first range

- **Decision**: The overview has the range of each preset. The form keeps which one is chosen, or that the range is
  a custom one. Only when it opens does it compare the dates of the budget with the presets.
- **Rationale**: Comparing after every change would hide the fields as soon as the user fills in the dates of a preset (FR-004). Nothing about
  the preset has to be saved.
- **Control**: The existing `SelectField`, without its empty option, because a range is always chosen. The fields are shown only for a custom
  range, which keeps the form short.
- **Alternatives considered**: Calendar periods, such as "This month" (the first version: late in a period, most of the budget is already over).

## 7. Date fields

- **Decision**: Move the single native field out of `DateTimeField` into a shared `DateField`, which code can also set.
- **Rationale**: The existing field already handles half-typed dates, which browsers report as empty. Setting a complete date works even then.
  Unlike for an entry, future dates are allowed.
- **Alternatives considered**: A calendar of our own (a large component to make accessible, while each system has one).

## 8. Errors in a row

- **Decision**: An error can also have an `index`, which says to which planned expense it belongs. Existing errors do not have it.
- **Rationale**: All invalid fields have to be reported at once and beside the field (FR-011), and several rows can have the same mistake.
- **Alternatives considered**: One message for the whole list (does not say which row).

## 9. Rows of planned expenses

- **Decision**: A new form starts with one empty row. There is always at least one, so "Remove" only shows from two rows on. Each row offers
  the categories that no other row has. "Add category" disappears once there are nine rows.
- **Rationale**: The same category twice is impossible by construction in the form (FR-009). Rust and the database refuse it as well.
- **Order**: Rows keep their order while the form is open. After saving, categories are always in the order of 001, like everywhere else.
- **An empty row**: Is reported like any other missing value, because silently dropping it could hide a forgotten amount.

## 10. Rules shared with accounts and entries

- **Decision**: The rules for an amount move to `pesos.rs`, and those for a name to `names.rs`. Accounts add that a name must be unique.
- **Rationale**: FR-007 to FR-009 ask for the same rules and messages. One function keeps them the same.

## 11. The home page

- **Decision**: One grid with columns of 7 and 3 parts from a page area of 720 pixels, and one column below that. It follows the width of the
  page area, not of the window, because the navigation bar changes it. The width gets a name in the shared theme.
- **Rationale**: At the default window size with the full bar, the page area is 744 pixels. Without the gap of 16, the columns are about
  510 and 218 pixels.
- **Entries in the narrow column**: Same content. The row arranges itself by the width of its list: less space at the sides, and
  the amount below the category. The amount wraps in the worst case and is never shortened.
- **Height**: Both panels are equally high and the page scrolls, as it does today.
- **While loading or after a failure**: Only the existing panel, at full width. Otherwise there would be two "Try again" buttons for the same
  problem.
- **Alternatives considered**: A list that scrolls inside the page (two things to scroll, and hidden entries); "Recently added" with
  fewer entries (against FR-030).

## 12. Which budget and categories the home page shows

- **Decision**: Rust sorts the budgets as FR-021 says. The home page shows the first one if it is current, which is the one that FR-027 asks
  for. Each budget also names its up to four categories with the largest share spent.
- **Exact shares**: Two shares are compared by multiplying whole centavos with 128-bit numbers, so rounding cannot change the order.

## 13. A new day

- **Decision**: The overview says for which day it was made. When the user opens a page or the budget form and that is no longer today, it is read
  again first. Saving and deleting read it anyway.
- **Rationale**: This is exactly what the edge case asks for, without a timer that has to survive a sleeping computer.

## 14. The bar

- **Decision**: One shared component: a track with a filled part, white and, when more is spent than planned, red and full. Screen readers skip it,
  because the amounts beside it say the same.
- **Rationale**: The words carry the meaning, so color and length are only a help (FR-019). React sets its width through the style object, which the
  app's content security policy allows.

## 15. Copying

- **Decision**: "Copy" opens the form for a new budget with the values of the original and the range that Rust has already added to each budget.
  Saving uses `create_budget`. There is no command for copying.
- **Rationale**: Nothing is saved until the user does so (FR-038), and the original cannot change.
