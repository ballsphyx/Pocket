# Contract: User Interface

This changes the [001](../../001-log-income-expenses/contracts/ui.md) and
[002](../../002-home-page/contracts/ui.md) UI contracts. What is not mentioned here stays the same.

## Layout

```text
Home, page area from 672 pixels wide         Home, narrower
+--------------------+---------+---------+   +-------------------+
| Total Balance      | Wallet  | GCash   |   | Total Balance     |
| ₱2,300.00          | ₱200.00 | ₱900.00 |   | ₱2,300.00         |
|                    +---------+---------+   +---------+---------+
|                    | BPI     | Savings |   | Wallet  | GCash   |
|                    | ₱500.00 | ₱700.00 |   | ₱200.00 | ₱900.00 |
+--------------------+---------+---------+   +---------+---------+
|                         See more       |   | BPI     | Savings |
+----------------------------------------+   | ₱500.00 | ₱700.00 |
| Recently added                         |   +---------+---------+
| ...                                    |   | See more          |
|                                        |   | Recently added... |
+----------------------------------------+   +-------------------+
```

| Part | Behavior |
|---|---|
| Navigation bar | Three page buttons: "Home", "Income/Expense", then "Accounts", each with an icon. Since [005](../../005-plan-budgets/contracts/ui.md), "Budget" is the fourth. "Home" opens the home page, like the Pocket name. In the strip, they show only their icon and have a tooltip. |
| Home page | The Total Balance, up to 4 account cards, "See more" if there are more accounts, then "Recently added". Without accounts, a message and "Go to Accounts" take the place of the cards. Since [005](../../005-plan-budgets/contracts/ui.md), the current budget is above or beside "Recently added". |
| Account cards | Beside the Total Balance when the page area is at least 672 pixels wide, otherwise directly below it. In the order in which the accounts were added, without a gap and in at most two rows of the same height: one card fills all of the space, two have a row each, the third of three fills the second row, and four are 2 by 2. None is wider than the Total Balance's card. |
| Accounts page | One panel, "Accounts", that fills the page. Only the list scrolls, so "Add account" stays in reach. |
| Income/Expense page | As before, with transfers in the list |

The page area is the window without the navigation bar and the page's margins. It reaches 672 pixels in a window of
about 928 pixels with the full bar, and of 768 pixels with the strip.

## Components

| Component | Behavior |
|---|---|
| `AccountCards` | The cards on the home page. Each shows the name, the type with its icon, and the balance. Since [004](../../004-edit-account-balance/contracts/ui.md), each opens its account. |
| `AccountsPage` | The list of accounts with "Add account" above it, or an invitation when there are none |
| `AccountRow` | The type's icon, the name, the type as text, the balance, and Edit and Delete buttons, which are [icons](../../../Designs/design.md#icon-buttons) |
| `AccountFormDialog`, `AccountForm` | Titled "New account" or "Edit account". A name and a type, and since [004](../../004-edit-account-balance/contracts/ui.md) also the balance when editing. Asks before closing would lose changes. |
| `DeleteAccountDialog` | The question before deleting, or the explanation why the account cannot be deleted |
| `ChoiceSwitch` | One of a few choices beside each other, the chosen one solid white. Used for the type of an entry and of an account. Can start with nothing chosen, show an error, and have a choice that cannot be used. |
| `EntryForm` | Also has an account, or "From" and "To" for a transfer |
| `EntryRow` | Also shows the account. A transfer has its own icon and shows both accounts. |
| `EntriesSection` | Renamed to `OverviewSection`, because the Accounts page also uses it |

## Text

| Where | Text |
|---|---|
| Home page without accounts | You have no accounts yet. Add one on the Accounts page to start logging. Button: "Go to Accounts" |
| Loading | "Loading your accounts…" on the Accounts page, and "Loading your entries…" on the other two |
| "Recently added" without entries, with accounts | Nothing here yet. Open Income/Expense to log your first entry. |
| "Recently added" without accounts | Nothing here yet. |
| Accounts page without accounts | You have no accounts yet. Add one for your cash, each e-wallet, and each bank account. |
| Income/Expense without accounts | You need an account before you can log an entry. Button: "Go to Accounts" |
| Log form, account field | Label "Account", with "Choose an account". Each option shows the balance, such as "GCash (₱900.00)". |
| Log form, below an empty account of an expense or below "From" | This account is empty. Choose another one, or log income to it first. |
| Log form, transfer fields | Labels "From" and "To", both with "Choose an account" |
| Log form, fewer than two accounts | To log a transfer, you need at least two accounts. |
| Log form, only for screen readers, after switching to "Transfer" | Now asks for the accounts the money moves from and to, and no category. |
| Log form, only for screen readers, after switching back | Now asks for a category and one account. |
| Save button for a transfer | Save transfer |
| Save button for an account | "Save account" for a new one, and "Save changes" when editing |
| Buttons of the delete question for a transfer | "Keep transfer" and "Delete transfer" |
| Buttons of the delete question for an account | "Keep account" and "Delete account" |
| Account form, below the name of a new account | A new account starts at ₱0.00. To add money you already have, log it as income. |
| Transfer in a list | BPI → Wallet. For screen readers: "From BPI to Wallet" |
| Delete question for an account | Delete this account? Then its name and type, and "This cannot be undone." |
| Account in use | This account cannot be deleted. Then the message from the [command contract](./tauri-commands.md#messages), and a "Close" button |
| Notifications for accounts | "Successfully added", "Successfully updated", or "Successfully deleted", then the account's name |
| Notifications for transfers | "Successfully logged", "Successfully updated", or "Successfully deleted", then "Transfer ₱1,000.00" and "BPI → Wallet" |

The dialogs for transfers are titled "New entry", "Edit transfer", and "Delete this transfer?".

## Behavior

- "Log" opens the form on "Expense". The account is empty, or already chosen when there is only one.
- An account with ₱0.00 or less can be chosen for an expense or as "From", but its message appears at once, and saving
  is refused. The message goes away when another account or "Income" is chosen. An edit does not show it for the
  account that the saved expense or transfer already takes from.
- The message for an amount that is more than the account has appears below the amount after trying to save. It goes
  away when the amount or the account changes, or "Income" is chosen.
- Without accounts, "Go to Accounts" replaces the "Log" button and is the page's main action. It is also the main
  action of the home page then.
- While accounts are loading or could not be loaded, neither "Log" nor "Go to Accounts" is shown on any page. After
  a failure, "Try again" is.
- The form for a new account starts with an empty name and no type chosen.
- The balance beside an account in the Log form is the saved one, also while an entry or transfer is edited.
- Switching the type keeps and clears values as described in the
  [data model](../data-model.md#screen-state). Focus stays on the chosen type, and the fields that change come after
  it. Error messages of the category and account fields disappear, and the others stay.
- When editing income or an expense, the switch offers only these two. When editing a transfer, there is no switch.
- The amount of a transfer has no plus or minus sign and no color, because it is neither income nor an expense.
- "See more" and "Go to Accounts" work like the button in the navigation bar: they open the page and move focus to
  its start.
- When saving is refused because of an account, or deleting because the account is in use, the accounts on screen are
  updated. An account in the Log form that is gone is no longer chosen. Its error message and all other values stay.
- Deleting asks first, as for entries. An account in use never gets as far as the question.
- After an account is deleted, focus moves to the "Accounts" panel, as after deleting an entry. The panel stays when
  the last account is deleted.
- Long names are shortened to one line ending with "…" on cards, and wrap on the Accounts page and in lists. Screen
  readers get the whole name.
- Balances wrap on cards and on the Accounts page, and are never shortened there.
- In the closed account field of the Log form, a name and balance that are too long together end with "…". Screen
  readers get all of it.
- Every negative balance has a minus sign: on cards, on the Accounts page, and in the Log form.

## Accessibility

| Element | What screen readers get |
|---|---|
| "Accounts" page button | "Accounts", and the current page when it is open |
| Account cards | A list named "Accounts". Each item reads its name, type, and balance. |
| Edit and Delete buttons | The account they are for, such as "Edit GCash, E-wallet" |
| `ChoiceSwitch` | A group of radio buttons with a name, its error, and the reason why a choice cannot be used |
| Log form, after switching to or from "Transfer" | Which fields it now asks for, without moving focus |
| Transfers | "Transfer", the amount, and "From BPI to Wallet" instead of the arrow |

## Design rules

How this feature meets the rules in [Designs/design.md](../../../Designs/design.md) where it adds something. The
[002 table](../../002-home-page/contracts/ui.md#design-rules) covers the rest.

| Rule | In this feature | Check |
|---|---|---|
| Usable at all window sizes | One layout change on the home page. All lists and forms wrap. | `responsive.e2e.ts` at the existing sizes, with 7 accounts, the longest name, and the largest balances |
| Reuse shared components | `Button`, `Dialog`, `SelectField`, `TextField`, `OverviewSection`, and the row layout are reused. `ChoiceSwitch` replaces a component instead of adding one. | Review |
| Most important content is most prominent | The Total Balance keeps the largest text. Account balances have the size of a section heading, in cards that are never wider. | End-to-end check of text and card sizes |
| Page headings | **Exception**: no visible page heading, as on the other pages ([reason](../plan.md#complexity-tracking)) | End-to-end check of heading levels |
| Same element, same look | Transfers look the same in both lists. **Exception**: notes are shortened on the home page, as for entries ([reason](../plan.md#complexity-tracking)). | Integration tests |
| At most one main action in each group | "Add account" on Accounts. "Log" or "Go to Accounts", never both, on Income/Expense. "Go to Accounts" on the home page without accounts, and otherwise none there. "See more" is quiet. | Integration tests |
| Color only for meaning | Transfers and account types have no color. Negative balances are red with a minus sign. | Component tests |
| Selected option is solid white | The chosen type in both forms, and the open page's button | Unit tests |
| Shared glass styles | Cards: `glass`, like the Total Balance's card | Review |
| Notifications | Same component, place, and time. Entries keep their type and amount in color. A transfer shows its amount without color and both accounts, and an account its name. | Integration tests |
