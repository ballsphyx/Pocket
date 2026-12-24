# Contract: User Interface

This changes the [003](../../003-manage-accounts/contracts/ui.md) UI contract. What is not mentioned here stays the same.

## Layout

```text
Edit account                              A balance adjustment in a list
+-----------------------------------+     +-------------------------------------------------+
| Name (required)                   |     | [±]  Wallet          Balance adjustment -₱150.00 |
| [ Wallet                        ] |     |      Dec 23, 2026, 6:30 PM                Delete |
| Type (required)                   |     +-------------------------------------------------+
| [ Cash ][ E-wallet ][ Bank ]      |
| Balance (required)                |
| [ ₱ 500.00                      ] |
| If you change it, the difference… |
| [         Save changes          ] |
| [            Cancel             ] |
+-----------------------------------+
```

The arrangement of the home page and its cards does not change.

## Components

| Component | Behavior |
|---|---|
| `AccountCards` | Each card is one button that opens the Accounts page at its account. It shows the same as before. |
| `AccountsPage`, `AccountRow` | When opened from a card, that account's row has focus |
| `AccountForm` | Has a balance when editing. It uses the same field as the amount of an entry. |
| `EntryRow` | Also shows balance adjustments, without "Edit" |
| `DeleteEntryDialog`, `NotifiedAmount` | Also for balance adjustments |
| `Button` | A variant for a whole card |
| `BalanceCard` | Unchanged: the Total Balance cannot be pressed, focused, or edited |

## Text

| Where | Text |
|---|---|
| Account form, balance | Label "Balance". Starts with the saved balance, such as "1,250.50" or "-30.00". |
| Account form, below the balance | If you change this, the difference is recorded as a balance adjustment, not as income or an expense. |
| Account form, invalid balance | The messages from the [command contract](./tauri-commands.md#messages) |
| Account form, below the name of a new account | As before |
| Balance adjustment in a list | The account's name, "Balance adjustment", and the difference, such as "-₱150.00" or "+₱150.00", then the date and time |
| Delete question | Delete this balance adjustment? Then "Balance adjustment of -₱150.00", the account, the date and time, and "This cannot be undone." |
| Buttons of the delete question | "Keep balance adjustment" and "Delete balance adjustment" |
| Notification after editing an account | "Successfully updated", the account's name, and the new balance if it differs from the one that the form opened with |
| Notification after deleting an adjustment | "Successfully deleted", "Balance adjustment -₱150.00", and the account's name |

## Behavior

- Pressing a card, or Enter or Space on it, opens the Accounts page and marks its button in the navigation bar. No form opens.
- The row of that account then has focus with a visible outline, also after a mouse press, and is scrolled into view. Tab
  goes to its "Edit" button.
- If the account is no longer in the list, focus goes to the start of the page, as from the navigation bar.
- "See more", "Go to Accounts", and the navigation bar do not move focus to an account.
- A card and its edge get lighter when it is pointed at. With keyboard focus, it has the same outline as every control.
- The edit form starts with focus on the name, like every form. After it closes, focus returns to "Edit".
- The balance field has the same typing help as an amount: commas appear by themselves. A typed minus sign stays, so that
  saving can explain it.
- The message below the balance goes away when the user changes the balance. All values stay after a refused save.
- Changing only the way the balance is written counts as a change when closing the form, but not when saving.
- In "Recently added", adjustments look the same as on the Income/Expense page, without "Delete".
- The difference always has a plus or minus sign and never a color.

## Accessibility

| Element | What screen readers get |
|---|---|
| Account cards | A list named "Accounts" with a button in each item, such as "Wallet, Cash, ₱500.00, go to account" |
| Row with focus after pressing a card | "Wallet, Cash, ₱500.00" |
| Balance field | Its label, that it is required, the explanation below it, and its error |
| Delete button of an adjustment | "Delete Balance adjustment of -₱150.00, Wallet, Dec 23, 2026, 6:30 PM" |

## Design rules

How this feature meets the rules in [Designs/design.md](../../../Designs/design.md) where it adds something.

| Rule | In this feature | Check |
|---|---|---|
| Usable at all window sizes | The label and difference of an adjustment wrap below a long name | `responsive.e2e.ts` at the existing sizes, with the longest name, the largest difference, and the edit form at 360 by 480 |
| Reuse shared components | `Button`, `AmountField`, `ListRow`, `DeleteDialog`, and `EntryRow` are extended. No new component. | Review |
| Most important content is most prominent | The Total Balance keeps the largest text. The cards look the same until they are pointed at. | Existing end-to-end check of text and card sizes |
| At most one main action in each group | "Save changes" in the form. Cards are not solid white. | Integration tests |
| Color only for meaning | Adjustments have no color. A negative balance stays red with a minus sign. | Component tests |
| Shared glass styles | Cards keep `glass`, and get lighter with a weaker hover color than controls, so that their gray text stays readable | Contrast in `theme.test.ts` |
| Notifications | Same component, place, and time. An account shows its name; an adjustment has no color. | Integration tests |
