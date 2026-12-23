# Research: Edit Account Balances

No technical unknowns remain. These are the design choices, checked against the current code. The database change was
tried outside the app on 11,000 made-up rows.

## 1. Recording a changed balance

- **Decision**: Balances stay calculated. A changed balance adds a row to `entries` with the type `adjustment`, whose
  `amount_centavos` is the new balance minus the saved one, and so can be negative.
- **Rationale**: The adjustment has to be in both lists, in the same order, and counted in the same limits (FR-016). In one
  table, the existing index and the shared, growing `id` already give both orders, and `delete_entry` already undoes it.
  The Total Balance stays the sum of the accounts by construction (FR-010).
- **Alternatives considered**: A stored balance (can disagree with the entries); a table of its own (both lists would be
  merged from two tables, and the order of adding is lost); a normal expense or income (the user decided against it); a
  positive amount with a direction (two values for what one sign says).

In code, "entry" keeps meaning any row of this table. Users only ever read "balance adjustment".

## 2. Changing the table

- **Decision**: A third migration step makes a new table that allows adjustments, copies every row with its ID, takes over
  the ID counter, and replaces the old table. The second step stays as it is, although it is not in a numbered release yet,
  because databases that already used it exist.
- **Rationale**: SQLite cannot change a `CHECK`. This is the same way as in step 2, in one transaction.
- **Trial**: With 11,000 rows and 20 accounts, it took 18 milliseconds. All rows and balances stayed the same, an ID that
  was deleted before was not used again, and undoing it halfway restored everything. SQLite refused an adjustment of zero,
  one with a category, a note, or a second account, and still refused entries that are negative or too large.
- **Size of an adjustment**: Unlike an entry, it has no upper limit in the database. An account can have more than
  ₱999,999,999.99, so going from there to a small balance needs a larger difference.
- **Alternatives considered**: Editing step 2 (a database that already ran it would never get the change); storing them as
  income with a special category (they would count as income).

## 3. Knowing whether the balance was changed

- **Decision**: The form sends the text of the field and the balance that it opened with. Rust reads the text and compares.
  If they are the same amount, the balance is left alone. Otherwise the new balance is validated, and the difference is
  taken from the balance that is saved at that moment, in the same transaction.
- **Rationale**: This gives all three rules at once. "500" for 500.00 is not a change. A negative or very large balance can
  stay when only the name changes (FR-004). A change from another window survives when the amount in the field is still the same,
  and otherwise the account ends with what they entered (FR-005). The rule stays in Rust, as the constitution requires.
- **Same as the saved balance**: If the entered balance happens to be the saved one already, there is no difference and
  nothing is recorded.
- **Alternatives considered**: Sending nothing when the text is unchanged (the frontend would decide what counts as the
  same amount); comparing only with the saved balance (saving a name could undo a change from another window).

## 4. A type of its own for editing

- **Decision**: `update_account` takes `AccountEdit`, which is `AccountInput` plus the two values of section 3.
  `create_account` keeps `AccountInput`.
- **Rationale**: A new account cannot be given a balance, whatever the caller sends (FR-009), without a rule that has to be
  checked.
- **Alternatives considered**: Optional fields in `AccountInput` (the backend would need to refuse or ignore them for new
  accounts); a separate `set_balance` command (name and balance could be half saved, against FR-006).

## 5. Reading pesos

- **Decision**: Reading the digits, commas, and decimals moves from the validation of entries to `pesos.rs`, together with
  writing pesos in a message. Entries and accounts each keep their own limits and messages. Only the balance reads a minus
  sign, so that it can say what is wrong.
- **Rationale**: FR-003 asks for the same rules. One function keeps them the same.
- **In the field**: The shared `AmountField` already leaves a typed minus sign in place. Pasting a negative amount is
  refused with its existing message, so a negative balance cannot get in that way either.

## 6. Adjustments cannot be made or edited as entries

- **Decision**: `create_entry` and `update_entry` refuse the type `adjustment`, and refuse to edit a row that is one. The
  list shows no "Edit" button for them, and the entry form's type does not accept one.
- **Rationale**: The only way to make one is through an account (FR-015, FR-018). The check in Rust only guards against
  bugs, like the one for transfers.

## 7. An account that adjustments use

- **Decision**: `inUseMessage` also counts balance adjustments, separately. Its advice depends on what uses the account,
  because adjustments can be deleted but not moved.
- **Rationale**: "Move them to another account" would be wrong for adjustments (FR-019). The text stays in Rust, in one
  place.

## 8. The cards on the home page

- **Decision**: Each card is one `Button`, with a new variant, inside the existing list item. The padding and rounded corners
  that all variants share today move to the variants that need them. The accessible name says what the card shows and does.
- **Rationale**: One real button gives the keyboard, Enter, Space, and focus for free, and the whole card reacts (FR-011,
  FR-012). The design rules ask for the shared component.
- **HTML**: A paragraph is not allowed inside a button, so `Balance` and the card's texts become spans that look the same.
- **Alternatives considered**: A click on the list item (not reachable with the keyboard); a link (nothing in the app is a
  web address, and the other ways to a page are buttons); an "Open" button in each card (smaller to press, and more
  clutter).

## 9. Focus on the account

- **Decision**: The app remembers which card was pressed, shows the Accounts page, and then moves focus to that account's row.
  Only that row can receive focus, and only from code. If it is not there, focus goes to the start of the page, as with the
  navigation bar. Choosing a page in any other way forgets it.
- **Rationale**: This is the way in which the app already moves focus to a new page, in the same function. Focusing also
  scrolls the list to the row. Its "Edit" button comes next in the tab order, because it is inside the row (FR-013).
- **Visible focus**: Browsers hide focus that a script moves after a mouse press. The row therefore shows its outline for any
  focus. The row has a name with the account's name, type, and balance, so that screen readers read it.
- **Alternatives considered**: Focus on "Edit" (screen readers would start with an action, and a second Enter would open the
  form by accident); each row always in the tab order (one more stop for every account); an effect in the row (it would take
  focus again after "Try again").

## 10. How an adjustment looks

- **Decision**: Like a transfer, its row names the account where entries have their category. The amount always has a plus or
  minus sign, in the normal text color, after the label "Balance adjustment". It has an icon of its own, a plus above a
  minus.
- **Rationale**: Label, sign, and icon tell it apart without color (FR-017). Green and red stay for income and expenses.
  Red for negative balances does not apply, because the difference is not a balance.
- **Notifications**: The design rules covered entries, transfers, and accounts, and an adjustment is none of these. With the
  project owner's approval, they now ask for its difference in the normal text color and its account (constitution 1.8.0).

## 11. Confirming a new balance

- **Decision**: After an edit, the notification adds the balance when it differs from the one the form opened with.
- **Rationale**: The returned account already has it, so nothing new is needed. If only the name was changed and another
  window changed the balance meanwhile, it shows that up-to-date balance, which is also true and useful.
