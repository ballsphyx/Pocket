# Research: Manage Accounts

No technical unknowns remain. These are the design choices, checked against the current code. The database
change in sections 1 and 2 was tried on 10,000 made-up entries, outside the app.

## 1. Storing entries and transfers

- **Decision**: One `entries` table holds income, expenses, and transfers. `entry_type` gets a third value,
  `transfer`. Every row has `account_id`, and a transfer also has `to_account_id` and no category. A `CHECK`
  makes sure of this.
- **Rationale**: Both lists show entries and transfers together (FR-026, FR-028). In one table, the existing
  index still gives the date order, and the shared, growing `id` still gives the order in which they were added.
  A transfer is one row, so it can never be half saved (FR-023).
- **Alternatives considered**: A `transfers` table (both lists would have to be merged from two tables, and two
  separate IDs cannot say which was added first); two linked rows per transfer, one out and one in (they can
  drift apart, and the list would have to join them again).

In code, "entry" therefore means any row of this table. The spec and the interface keep calling income and
expenses "entries" and a transfer "transfer", except in the headings "Entries" and "New entry", which cover all
three.

## 2. Moving existing entries into accounts

- **Decision**: A second migration step creates `accounts`, adds "Cash" only if there are entries, copies the
  entries into a new table with that account, and replaces the old table. It is written only in SQL.
- **Rationale**: SQLite cannot change a `CHECK` or add a required column without a value, so the table has to be
  replaced. `rusqlite_migration` runs each step in one transaction and remembers which have run, so it happens
  once, and fully or not at all (FR-017). In the trial, 10,000 entries took 12 milliseconds, every value stayed
  the same, and the balance of "Cash" equaled the old Total Balance. Undoing it halfway restored the old table.
- **IDs**: The new table takes over the old one's counter, so that an ID is still never used again.
- **Alternatives considered**: An optional account on old entries (balances would not add up, and every query
  would need a special case); creating "Cash" in code when the app starts (it could run twice, or stop halfway);
  copying the file first (the user decided against it, because the change is all or nothing).

## 3. Rejecting what the database must never hold

- **Decision**: Rust checks everything first. As a second line of defence, foreign keys stop entries without an
  account and the deletion of an account in use. The app turns foreign keys on itself for each connection.
- **Rationale**: The bundled SQLite already has them on by default. Saying so in the code keeps that from
  depending on a build setting. In the trial, SQLite refused a missing account, equal accounts on both sides, and
  the deletion of an account in use.

## 4. Unique names

- **Decision**: Each account also stores `name_key`, its name in lower case as Rust makes it, with a `UNIQUE`
  constraint.
- **Rationale**: SQLite ignores case only for the letters A to Z. In the trial, it treated "Ñ" and "ñ" as
  different, which would allow both "PIÑA" and "piña" (FR-002).
- **Alternatives considered**: `COLLATE NOCASE` (wrong for ñ); comparing with all names in Rust without a
  constraint (no second line of defence).

- **Spaces**: Rust turns each run of spaces or line breaks into one space before it checks and saves a name, so
  "BPI  Savings" and "BPI Savings" are the same name.
- **Accents**: An accented letter can be stored as one character or as two. Treating both as the same needs another
  dependency, for a case that keyboards hardly ever cause and that does no harm. They count as different.

## 5. Balances

- **Decision**: Balances are never stored. One query adds up the income, expenses, and both sides of transfers
  of each account, and counts what uses it. The Total Balance is the sum of the results, in Rust.
- **Rationale**: A stored balance can become wrong. Adding up the accounts makes FR-007 true by construction. The
  query took 8 milliseconds with 10,000 entries, 1,000 transfers, and 20 accounts, far below the limit of 1
  second (SC-007).
- **Largest balance**: The frontend receives whole centavos as a JavaScript number, which is exact up to about ₱90
  trillion. The limit in FR-006 is ₱11 trillion.
- **Alternatives considered**: Stored balances kept up to date with triggers (more to go wrong, for speed that is
  not needed); one query for each account (slower and more code).

## 6. How the frontend gets accounts

- **Decision**: `get_overview` also returns `accounts`, with their balances. There is no command that reads only
  accounts.
- **Rationale**: Balances, lists, and the Total Balance then come from the same moment, and every page can only
  show the same numbers (FR-029). Loading, failure, "Try again", and refreshing after a change already work for
  this result, so FR-031 needs nothing new.
- **Alternatives considered**: A `list_accounts` command (a second loading state, and pages could disagree).

## 7. Commands for transfers

- **Decision**: The existing commands for entries also handle transfers. `EntryInput` gets `accountId` and
  `toAccountId`. An edit that would turn a transfer into income or an expense, or the other way round, is refused.
- **Rationale**: The form, validation of the amount, note, and date, saving, and deleting are the same. One path
  is tested once. The form never offers the refused change (FR-037), so that check only guards against bugs.
- **Alternatives considered**: `create_transfer`, `update_transfer`, and `delete_transfer` (three commands that
  repeat the others).

## 8. Deleting an account in use

- **Decision**: Rust writes the explanation, such as "GCash is used by 3 entries and 1 transfer…", and sends it
  with the account as `inUseMessage`. The dialog shows it at once instead of the question. `delete_account`
  checks again and returns the same text as a new kind of error, `inUse`.
- **Rationale**: Users learn it before confirming something that cannot happen, and the rule and its wording stay
  in one place, in Rust.
- **Alternatives considered**: Asking first and failing afterwards (a pointless question); sending the counts for
  the frontend to judge (moves the rule out of Rust).

## 9. The Log form

- **Decision**: `EntryForm` stays one form. Its type switch gets "Transfer". A shared `ChoiceSwitch` replaces
  `EntryTypeSwitch`, and the form for accounts uses it for its three types.
- **Rationale**: Switching has to keep the amount, note, and date (FR-036), which is simplest when they never
  leave the form. The two switches look and behave the same because they are the same component.
- **With one account**: "Transfer" is shown but cannot be chosen, with the reason below the switch, so that users
  learn that it exists (FR-025).

## 10. Accounts on the home page

- **Decision**: The Total Balance and the account cards are side by side when the page area is at least 42rem (672
  pixels) wide, and below each other otherwise. This uses a container query and Tailwind's own `@2xl` size. The
  cards are in two columns in both layouts. With 1 or 2 cards, each takes both columns, and so does the third of 3.
- **Rationale**: What matters is the space next to the navigation bar, not the window. With the full bar, the cards
  move beside the balance from a window of about 928 pixels, so also in the size in which the app opens (1000).
  With the strip, they do from 768. A 2 by 2 block of 4 cards is about as high as the Total Balance's card.
- **No gaps**: The user decided that one account fills the space and that two have a row each. With two rows at most,
  "Recently added" is never lower than with 4 accounts. A card can now be as wide as the Total Balance's, which
  stays most prominent through its place and its much larger text.
- **Smooth sidebar**: The page area changes its width only once when the bar is toggled, so the layout can change at
  most once as well.
- **Alternatives considered**: The window's width (at 768 pixels with the full bar, the cards would be too narrow
  for large balances); one row of 4 cards (too narrow in almost every window); a row for each account (4 rows would push "Recently
  added" far down).
