# Contract: User Interface

One screen holds the Total Balance, the entry form, and the list.

## Layout

| Window width | Layout |
|---|---|
| 360 to 767 pixels | One column: balance, form, list |
| 768 pixels and up | Form on the left. Balance on the right, with the list below it |

The window cannot be made narrower than 360 pixels. Long notes wrap, and nothing scrolls sideways.

## Components

| Component | Behavior |
|---|---|
| `BalanceCard` | Shows the Total Balance. Negative values have a minus sign as well as a color. |
| `AmountField` | Always shows ₱ and adds commas while typing, keeping the cursor beside the same digit. |
| `EntryForm` | Used for both new entries and editing. Starts on "Expense" for new entries. |
| `EntryList` | Shows entries newest first, "Show more" when more exist, and an invitation when empty. |
| `EntryRow` | Shows type as text, amount, category, date and time, note, and Edit and Delete buttons. |
| `Dialog` | Shared by editing, delete confirmation, and discarding changes. Escape cancels, and focus returns to the opener, or to the list if that entry is gone. |

## Behavior

- Required fields are marked, and every field has a visible label.
- Each error appears beside its field and is announced to screen readers. Focus moves to the first
  invalid field.
- While saving or deleting, the button is disabled and repeat submissions are ignored.
- After a new entry is saved, a confirmation appears and the form resets to "Expense" with empty
  fields. After an edit is saved, the dialog closes, a confirmation appears, and the new-entry form is
  untouched. Confirmations stay for at least 5 seconds or until replaced.
- After a failure, a message appears and the values stay.
- Closing an edit with changes asks whether to discard them.
- The delete confirmation shows the entry's type, amount, category, and date and time.
- Switching entry type clears only the category.
- A loading message shows until entries are ready.
- If loading fails, a message and a "Try again" button replace the list and balance. A failure is
  never shown as ₱0.00 or an empty list.
- If saving succeeds but refreshing fails, the app says that the entry was saved, so that the user
  does not log it twice.
- Amounts appear as ₱1,987.50 and -₱30.00, and dates as Dec 23, 2026, 6:30 PM.
- Every action works with the keyboard alone, with visible focus.
- The screen meets WCAG 2.1 level AA.
