# Contract: User Interface

> **Changed by [Accounts and Transfers](../../003-manage-accounts/contracts/ui.md) (003):** the form also
> has an account and can log a transfer, the list also shows transfers, and the "Log" button needs an account.
> The delete question and the notifications for transfers, and what switching the type clears, are described there.

One page, Income/Expense, holds the list of entries. The form opens over it. The home page and the
navigation bar are in the [002 UI contract](../../002-home-page/contracts/ui.md).

## Layout

At every width, the list fills the page. Only the entries scroll, so the "Log"
button above them stays in reach. The form for a new entry opens in the middle of the window.

The window cannot be made narrower than 360 pixels. Long notes wrap, and nothing scrolls sideways.

## Components

| Component | Behavior |
|---|---|
| `BalanceCard` | Shows the Total Balance. Negative values have a minus sign as well as a color. Shown only on the home page. |
| `AmountField` | Always shows ₱ and adds commas while typing, keeping the cursor beside the same digit. |
| `EntryForm` | Used for both new entries and editing. Starts on "Expense" for new entries. |
| `Notification` | A pop-up at the top of the window that confirms a finished action. |
| `EntryFormDialog` | Holds the form, titled "New entry" or "Edit entry". Asks before closing would lose changes. |
| `EntryList` | On this page, shows entries newest first, "Show more" when more exist, and an invitation when empty. |
| `EntryRow` | On this page, shows type as text, amount, category, date and time, note, and Edit and Delete buttons, which are [icons](../../../Designs/design.md#icon-buttons). |
| `Dialog` | Shared by logging, editing, delete confirmation, and discarding changes. Escape cancels, and focus returns to the opener, or to the list if that entry is gone. |

## Behavior

- Required fields are marked, and every field has a visible label.
- Each error appears beside its field and is announced to screen readers. Focus moves to the first
  invalid field.
- While saving or deleting, the button is disabled and repeat submissions are ignored.
- After a new entry or an edit is saved, the dialog closes and a notification appears. After a deletion,
  one also appears. They follow the notification rules in [Designs/design.md](../../../Designs/design.md).
- Notifications say "Successfully logged", "Successfully updated", or "Successfully deleted", then the
  type and amount, such as "Expense ₱12.50".
- After a failure, a message appears and the values stay.
- Closing a new entry or an edit with changes asks whether to discard them.
- The delete confirmation shows the entry's type, amount, category, and date and time.
- Switching entry type clears only the category.
- A loading message shows until entries are ready.
- If loading fails, a message and a "Try again" button replace the list. A failure is never
  shown as an empty list.
- If saving succeeds but refreshing fails, the app says that the entry was saved, so that the user
  does not log it twice.
- Amounts appear as ₱1,987.50 and -₱30.00, and dates as Dec 23, 2026, 6:30 PM.
- Every action works with the keyboard alone, with visible focus.
- The screen meets WCAG 2.1 level AA.
