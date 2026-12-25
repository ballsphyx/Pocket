# Feature Specification: Track Loans

**Feature Branch**: `006-track-loans`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "Add a "Loans" feature. A user can choose to add an installment loan, personal loan. In an installment loan, the fields are: Store or lender, Bill, total payments, next payment due (calendar selection), Interval. for a personal loan, a user can either choose if its a "I borrowed" or "I lent". The fields for I borrowed are: Amount, Who from,To What account, and date borrowed and a toggle button on the top right of the form if the user wants to pay in scheduled payments which will show additional fields if toggled such as: number of payments, how often with a dropdown of "daily, weekly, monthly, yearly" same for installments. For i lent: Amount, Who to, From what account, and date lent. When creating a budget and it overlaps with a due date on loans, the loan will automatically show up as a category for that budget. Otherwise, it can display as an additional category in the dropdown as the name of the installment or the name of the borrower with "<name>'s debt". Someone borrowing from me will deduct my balance for the account chosen and will add when i record the debt as paid. Me lending from someone will add to the account i choose This will add itself as a category when planning a budget as well. The Loans page will display all the loans, the earliest due date, n/t paid, the amount to be paid in total. From the list, u can click on one to see a more detailed view of that debt such as the amount to be paid every interval and their due dates. The amount to be paid per interval will be calculated by: amount * total payments. As well as the history."

This builds on [Log Income and Expenses](../001-log-income-expenses/spec.md) (001), [Home Page](../002-home-page/spec.md)
(002), [Manage Accounts](../003-manage-accounts/spec.md) (003), [Edit Account Balances](../004-edit-account-balance/spec.md)
(004), and [Plan Budgets](../005-plan-budgets/spec.md) (005).

In this document:

- An **installment loan** is something that the user pays off to a store or lender in several payments.
- A **personal loan** is money between the user and a person. It is **borrowed** when the user received it and **lent** when
  the user gave it.
- The user **owes** installment loans and borrowed loans. Lent loans are **owed to the user**.
- A **payment** is money that pays back a loan. It leaves an account of the user for a loan that they owe, and arrives in one for
  a loan that is owed to them.
- A loan is **scheduled** when it has due dates: every installment loan, and each borrowed loan with scheduled payments.
- The **total** of a loan is everything that has to be paid for it. **Paid** is the sum of its payments and, for an installment loan, of those already made before it was
  added. **Left** is the total minus what is paid.
- A loan is **paid** when nothing is left to pay, and **overdue** when an unpaid due date is before today. A payment that is due today is not overdue.

## Clarifications

### Session 2026-12-24

- Q: Is "Bill" the amount of each payment, or the total that is split over the payments? → A: The amount of each payment. The total is the bill
  multiplied by the total payments.
- Q: Can a payment be a different amount than what is due? → A: The user logs the amount that was actually paid back. This applies to loans without due
  dates, so to every lent loan and to borrowed loans without scheduled payments. A scheduled payment is always the amount that is due.
- Q: Is money that the user lent a budget category too? → A: No. Only loans that the user owes are.
- Q: When an installment loan was already being paid before it is added, does Pocket know how many payments were made? → A: Yes. The form has a
  "Payments already made" field that starts at 0. They count as paid and in the total, but change no balance.
- Q: Does adding an older personal loan change the balance of its account? → A: No. Only a loan that is dated today changes it. An earlier one is saved
  without changing any balance. Its payments change balances as usual.
- Q: Does a new budget include loan payments that are overdue from before its first day? → A: No. Only payments that are due within its dates are added.
- Q: What happens to the balances when a loan is deleted? → A: Everything that the loan and its payments changed is undone, also for a loan that is
  paid. The confirmation shows the change of each account first.
- Q: Is a loan added to budgets that were saved before it? → A: Not by itself. The budget shows that the loan is due and not planned, with a button that
  opens the budget's form with the loan filled in.
- Q: What does a notification about a loan show? → A: Just the loan's name and a ">" icon button that opens the details of that loan.
- Q: How is a personal loan entered that was already partly paid back? → A: With what is left as its amount. The form says so, and there is no field for the earlier part.
- Q: What if the last payment of such a loan was made today, so that its date is today and the balance would change? → A: The form warns before saving that the balance will change.
- Q: Does a budget say that it plans less for a loan than what is due? → A: No. Only loans that are not planned at all are pointed out.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Keep Track of an Installment Loan (Priority: P1)

A user bought a phone that they pay off monthly. They choose "Loans" in the navigation bar, add an installment loan for "Home
Credit" with a bill of ₱1,500.00, 12 payments, the next one due on January 15, 2027, and "Monthly". The Loans page then shows
when the next payment is due, that 0 of 12 are paid, and that it comes to ₱18,000.00. In January, they record the first payment.

**Why this priority**: It introduces the page, the due dates, and the payments that everything else relies on.

**Independent Test**: Add an installment loan, record one payment from an account, and confirm that the due date, what is paid, and the total in the
list and the balance of the account are right, also after a restart.

**Acceptance Scenarios**:

1. **Given** any page is open, **When** the user chooses "Loans" in the navigation bar, **Then** the Loans page opens and its
   button is marked as the current page.
2. **Given** there are no loans, **When** the user opens the Loans page, **Then** a message says so and offers to add one.
3. **Given** the form for a new loan, **When** the user chooses "Installment loan", **Then** it asks for the store or lender, the
   bill, the total payments, the payments already made, the next payment due, and the interval.
4. **Given** "Home Credit" with a bill of 1500, 12 payments, January 15, 2027, and "Monthly", **When** the user saves it, **Then**
   it is listed with January 15, 2027, "0/12 paid", and ₱18,000.00, and no balance has changed.
5. **Given** that loan and an account "BPI" with ₱5,000.00, **When** the user records a payment from "BPI", **Then** "BPI" has
   ₱3,500.00, and the loan shows February 15, 2027 and "1/12 paid".
6. **Given** an account with ₱1,000.00, **When** the user tries to pay ₱1,500.00 from it, **Then** nothing is saved, and a message
   says that the account does not have enough.
7. **Given** a bill of 1500, 12 total payments, and 4 already made, **When** the user saves the loan, **Then** it shows "4/12 paid" and ₱18,000.00 in
   total, and no balance has changed.
8. **Given** the form is open, **When** the user saves with fields that are empty or invalid, **Then** nothing is saved, each
   of them has a message, and the entered values are kept.

---

### User Story 2 - Borrow from and Lend to People (Priority: P2)

The user borrows ₱3,000.00 from Ana, which goes to their "GCash" account, and agrees to pay it back in 3 monthly payments. Later, they
lend ₱500.00 in cash to Ben. Ben pays back ₱200.00 first and the rest later. The user records the amount each time, and the money is in their
account again.

**Why this priority**: Without it, borrowed and lent money makes the balances wrong, but it reuses the page and payments of
Story 1.

**Independent Test**: Borrow into one account and lend from another, record both as paid, and confirm both balances after each step.

**Acceptance Scenarios**:

1. **Given** the form for a new loan, **When** the user chooses "Personal loan", **Then** they can choose "I borrowed" or "I lent",
   and the fields follow that choice.
2. **Given** "GCash" with ₱200.00, **When** the user borrows ₱3,000.00 from Ana to "GCash", dated today, **Then** "GCash" has ₱3,200.00, the Total
   Balance is ₱3,000.00 higher, and the loan is listed as money that the user owes.
3. **Given** "I borrowed" is chosen, **When** the user turns on "Scheduled payments" at the top right of the form, **Then** the
   number of payments and how often are asked for too. When they turn it off, both go away.
4. **Given** ₱3,000.00 borrowed on December 24, 2026 with 3 monthly payments, **When** the user opens the loan, **Then** it shows
   ₱1,000.00 due on January 24, February 24, and March 24, 2027.
5. **Given** ₱3,000.00 borrowed without scheduled payments, **When** the user views the list, **Then** it shows "No due date" and
   "₱0.00 of ₱3,000.00 paid".
6. **Given** "Cash" with ₱800.00, **When** the user lends ₱500.00 to Ben from "Cash", dated today, **Then** "Cash" has ₱300.00, and the loan is
   listed as money that is owed to the user.
7. **Given** that loan, **When** the user records that Ben paid ₱200.00 to "Cash", **Then** "Cash" has ₱500.00, and the loan shows
   "₱200.00 of ₱500.00 paid".
8. **Given** the loan after that payment, **When** the user records another ₱300.00 to "Cash", **Then** "Cash" has ₱800.00, and the loan is
   shown as paid.
9. **Given** ₱300.00 is left of a loan, **When** the user enters a payment of ₱400.00, **Then** nothing is saved, and a message says that at
   most ₱300.00 can be entered.
10. **Given** "Cash" with ₱300.00, **When** the user tries to lend ₱500.00 from it, dated today, **Then** nothing is saved, and a message says
    that the account does not have enough.
11. **Given** "GCash" with ₱3,200.00, **When** the user adds ₱3,000.00 borrowed from Ana to "GCash", dated yesterday, **Then** the form says that the
    balance will not change, the loan is saved, and "GCash" still has ₱3,200.00.

---

### User Story 3 - Plan Loans in a Budget (Priority: P3)

The user plans a budget for January. "Home Credit" is already in it with ₱1,500.00, because a payment is due on January 15. They also
want to pay back some of what they borrowed from Ana, which has no due date, so they choose "Ana's debt" as a category.

**Why this priority**: It keeps users from forgetting a payment in their plan, but needs both loans and budgets.

**Independent Test**: With a payment due on January 15, open the form for a budget for January and confirm that the loan is in it.
Change the dates to February 1 to 10 and confirm that it is not, but can be chosen.

**Acceptance Scenarios**:

1. **Given** ₱1,500.00 is due to "Home Credit" on January 15, 2027, **When** the user chooses January 1 to January 31, 2027 for a
   new budget, **Then** "Home Credit" is a planned expense with ₱1,500.00.
2. **Given** a loan with ₱200.00 due every week from January 4, 2027, **When** the user plans a budget for January, **Then** it has
   ₱800.00 for the 4 due dates in that month.
3. **Given** the form of scenario 1, **When** the user changes the dates to February 1 to February 10, **Then** "Home Credit" is no
   longer a planned expense, but can be chosen in the dropdown of categories.
4. **Given** ₱3,000.00 borrowed from Ana without due dates, **When** the user opens the dropdown of categories in a budget,
   **Then** "Ana's debt" is in it.
5. **Given** a budget with an expected income of ₱20,000.00 and ₱1,500.00 for "Home Credit", **When** the user records that payment
   within its dates, **Then** the budget shows ₱1,500.00 of ₱1,500.00 spent for "Home Credit", and ₱1,500.00 less remains.
6. **Given** a current budget without "Home Credit", **When** the user records a payment for it, **Then** the payment is shown as not
   planned, and that much less remains.
7. **Given** a saved budget for January 1 to January 31, 2027, **When** the user adds a loan with ₱1,500.00 due on January 15, **Then** the budget
   shows that ₱1,500.00 for this loan is due and not planned, and its planned expenses are unchanged.
8. **Given** that budget, **When** the user presses the button beside this message, **Then** the form for the budget opens with the loan as a planned
   expense of ₱1,500.00. After they save it, the message is gone.
9. **Given** a current budget, **When** the user borrows money, **Then** neither the income received nor what remains changes.

---

### User Story 4 - See the Details and History of a Loan (Priority: P4)

The user wonders how much they still owe "Home Credit" and whether they paid in March. They press the loan in the list, and see every
due date with its amount and whether it is paid, and everything that happened to the loan so far.

**Why this priority**: The list already answers the most frequent questions. The details are for checking.

**Independent Test**: Open a loan with 12 payments of which 3 are paid, and confirm its 12 due dates, their amounts, what is paid and
left, and the 3 payments in the history.

**Acceptance Scenarios**:

1. **Given** "Home Credit" with 3 of 12 payments of ₱1,500.00 paid, **When** the user presses it in the list, **Then** its details show
   ₱18,000.00 in total, ₱4,500.00 paid, ₱13,500.00 left, and 12 due dates with ₱1,500.00 each, of which 3 are marked as paid.
2. **Given** the same details, **When** the user views the history, **Then** it has the 3 payments with their amounts, dates, and
   accounts, the latest first.
3. **Given** a personal loan, **When** the user views its history, **Then** it also has the borrowing or lending itself, with its
   amount, date, and account.
4. **Given** a loan with a bill of ₱1,500.00, 12 total payments, and 4 already made when it was added, **When** the user opens it, **Then** its details show
   ₱12,000.00 left and 8 due dates, and say that 4 payments were made before.
5. **Given** a payment for "Home Credit" was just recorded from the list, **When** the user presses ">" in the notification, **Then** the details of "Home Credit" open.
6. **Given** a loan was just deleted, **When** the notification appears, **Then** it has the loan's name and no button.
7. **Given** the details are open, **When** the user goes back, **Then** the list is shown with focus on the same loan.

---

### User Story 5 - Correct or Delete a Loan (Priority: P5)

The user recorded a payment twice, so they delete one of the two. They also notice a typing error in the name of a lender and correct it.

**Why this priority**: Mistakes happen, but less often than everything above.

**Independent Test**: Record a payment, delete it, and confirm that the loan and the balance are as before. Then delete the loan
and confirm that every balance is as it was before the loan was added.

**Acceptance Scenarios**:

1. **Given** a loan with 2 of 12 payments made, **When** the user deletes one of them and confirms, **Then** the loan has "1/12 paid",
   and the account has that amount back.
2. **Given** a loan without payments, **When** the user edits its bill or due date and saves, **Then** its total and due dates follow.
3. **Given** a borrowed loan of ₱3,000.00 without payments that raised the balance of its account, **When** the user changes the amount to 2500, **Then** the account has
   ₱500.00 less than before.
4. **Given** a loan with payments, **When** the user edits it, **Then** they can change its name, and the form says that the
   payments have to be deleted before anything else can be changed.
5. **Given** any loan, **When** the user chooses to delete it, **Then** they are asked first, with its name and how the balance of each
   account will change. After they confirm, the loan and its history are gone, and those balances have changed accordingly.

### Edge Cases

- **Amount that cannot be divided evenly**: the last payment takes the difference. ₱1,000.00 in 3 payments is ₱333.33, ₱333.33, and
  ₱333.34.
- **Payment of such a loan deleted later**: the last payment still takes the difference. If the one of ₱333.34 is deleted and the other two stay, ₱333.34 is due again. If one of
  ₱333.33 is deleted, ₱333.33 is due.
- **Personal loan that was partly paid back before it is added**: the user enters what is left as the amount. With scheduled payments, they also enter only the payments
  that are left, and as the date borrowed that of the last payment, so that the due dates are right. If that was today, the loan changes the balance like any loan from today. The form
  says so before it is saved, and the user can correct the balance as in 004.
- **Amount too small for the number of payments** (less than ₱0.01 each): not accepted.
- **Payments due within a budget that add up to more than ₱999,999,999.99**: filled in exactly, but the budget can only be saved with a lower amount, as for any
  planned expense. The message says so.
- **Due on the 29th, 30th, or 31st, in a month without that day**: due on the last day of that month, and on the usual day again
  afterwards. From January 31, it is February 28 and then March 31. The same holds for February 29 with "Yearly".
- **Next payment due in the past**: accepted. The loan is then overdue at once.
- **Installment loan of which some payments were already made**: the user enters how many. With 4 of 12 made, the loan starts at "4/12 paid", its total
  is that of all 12, and "Next payment due" is the date of the 5th.
- **All payments already made**: not accepted, because there would be no next payment.
- **Several payments overdue**: the list shows the earliest of them. Each recorded payment covers the earliest one that is unpaid.
- **Payment before its due date**: accepted. In a budget, it counts on the day it was made, not on its due date. A budget that already
  planned it for later keeps the planned amount, with nothing spent on it.
- **Payment dated before the personal loan itself**: not accepted.
- **Paying more than is left**: not accepted, and not possible for a loan that is paid. Interest or a gift on top of a personal loan is
  logged as income or an expense.
- **Paying more or less than a scheduled payment**: not possible. Users can record several payments one after another to pay ahead.
- **Two loans with the same name**: accepted, such as borrowing from Ana twice. Wherever one of them is chosen, what is left
  and the next due date are shown too. In budgets, their names also have the total and, for a borrowed loan, its date. If these are the
  same too, they are numbered.
- **Name that ends in "s"**: still "<name>'s debt", such as "Carlos's debt".
- **No accounts yet**: installment loans can be added. For a personal loan or a payment, a message says that an account is needed first
  and offers "Go to Accounts".
- **Payment overdue from before the first day of a new budget**: not added to the budget. The user can raise the planned amount of the loan, or choose
  the loan in the dropdown when nothing else of it is due.
- **Loan added after a budget for the same dates was saved**: the budget does not change, but shows that the loan is due and not planned (FR-045).
- **User removes a loan from the form for a budget**: it stays removed until the form is closed, even if the dates change. The saved budget shows that it is
  due and not planned, like any other.
- **User changes the amount of a loan in the form for a budget**: their amount is kept, even if the dates change.
- **Loan that is planned in a budget is deleted**: the budget keeps the planned amount under the same name, followed by "(deleted)", with nothing spent on it.
- **Loan that is planned in a budget is paid or renamed**: it stays in the budget, with its new name.
- **Deleting a loan that is paid**: its payments are undone too. For an installment loan of ₱18,000.00, that much is back in the accounts, which the
  confirmation says first.
- **Deleting a borrowed loan or a received payment when the money is already spent**: accepted, and the balance can become negative,
  as when income is deleted.
- **Loan or payment deleted in another window**: a user who tries to change it is told that it no longer exists, and the page is updated.
- **Same payment recorded in two windows**: the second one is refused, with a message that the loan has changed. It does not cover the next due date.
- **Everything about a loan edited while another window recorded a payment for it**: refused, with a message that the loan now has payments. Nothing is changed.
- **Budget plans less for a loan than what is due**: the budget does not point this out.
- **Save pressed repeatedly**: only one loan or payment is added.
- **App closes or power is lost while saving**: afterwards the loan or payment and the balance are both saved, or neither is.
- **Midnight passes while Pocket is open**: what is overdue is right the next time a page is opened or something is saved or deleted. For a form, "today" is
  the day on which it was opened, so a loan dated today still changes the balance when it is saved just after midnight.
- **Loan from an earlier day that is not in the balance yet**: the balance does not change when it is added. The user corrects it as in 004.
- **Very long names, very large amounts, or thousands of due dates**: everything stays readable, and no amount is shortened.

## Requirements *(mandatory)*

### Functional Requirements

**Navigation**

- **FR-001**: The navigation bar MUST have a "Loans" button with an icon, after "Budget", which opens the Loans page. It MUST behave like
  the other page buttons in the full bar, in the strip, and in narrow windows.

**Loan form**

- **FR-002**: Users MUST be able to add any number of loans. The form MUST let them choose "Installment loan" or "Personal loan", and for a
  personal loan "I borrowed" or "I lent". It MUST start with "Installment loan", and "Personal loan" with "I borrowed".
- **FR-003**: The form MUST have exactly these fields, all of them required:

  | Kind | Fields |
  |---|---|
  | Installment loan | Store or lender, Bill, Total payments, Payments already made, Next payment due, Interval |
  | Personal loan, I borrowed | Amount, Who from, To what account, Date borrowed |
  | The same with scheduled payments | Also: Number of payments, How often |
  | Personal loan, I lent | Amount, Who to, From what account, Date lent |

- **FR-004**: For "I borrowed" only, the form MUST have a "Scheduled payments" switch at its top right, which is off at first. The
  fields for the schedule MUST be shown only while it is on.
- **FR-005**: "Interval" and "How often" MUST be dropdowns with "Daily", "Weekly", "Monthly", and "Yearly", and MUST start with
  "Monthly".
- **FR-006**: The fields MUST follow these rules:
  - Store or lender, Who from, and Who to: the rules for the name of a budget (005 FR-007).
  - Bill and Amount: the rules for the amount of an entry (001 FR-003 and FR-024).
  - Total payments and Number of payments: a whole number from 1 to 3,650.
  - Payments already made: a whole number from 0 to one less than the total payments, starting with 0.
  - Next payment due: chosen in a calendar or typed, from January 1, 1900. No due date of the loan may be after December 31, 9999.
  - Date borrowed and Date lent: chosen in a calendar or typed, from January 1, 1900 to today, and starting with today.
  - Accounts: the rules for the account of an entry (003 FR-012).

  For a personal loan, the form MUST say that when a part was already paid back, only what is left is entered as the amount.
- **FR-007**: When the user switches the kind of loan, everything entered in a field that both kinds have MUST be kept. The names in "Store or
  lender", "Who from", and "Who to" count as the same field, and so do both numbers of payments and both intervals.
- **FR-008**: The system MUST NOT save an invalid loan or payment, however it is submitted. Every invalid field MUST be reported at the same time with how to
  fix it, and the entered values MUST be kept.
- **FR-009**: Adding and editing loans and recording payments MUST use a form in the middle of the window, with the same rules for opening, closing,
  discarding, focus, and confirmation as the form for an account (003 FR-011).

**Amounts and due dates**

- **FR-010**: The total of a loan and the amount of each payment MUST be calculated by the system. For a personal loan, the total
  is its amount, and with a schedule each payment is the amount divided by the number of payments. For an installment loan, the bill is the
  amount of each payment, and the total is the bill multiplied by the total payments. Every total, and every balance up to
  ₱25,000,000,000,000.00 above or below zero, MUST be exact and shown in full.
- **FR-011**: Divided amounts MUST be rounded down to two decimal places, and the last payment MUST take the difference, so that all payments add up
  to exactly the total. This MUST also hold after any payment is deleted: the last unpaid payment is then what is left after the others. While the user fills in a scheduled loan, the form MUST show the total and the amount of each payment as soon as they can
  be calculated.
- **FR-012**: The first due date MUST be "Next payment due" for an installment loan, which then has as many due dates as payments that were not already made, and one interval after "Date borrowed" for a borrowed loan.
  Every further one MUST be counted in whole intervals from "Next payment due" or "Date borrowed", and not from the due date before it. When a month does not
  have the day, it MUST be the last day of that month.
- **FR-013**: A borrowed loan without a schedule and a lent loan have no due date and no number of payments. What is paid of them is shown as an amount (FR-029).

**Payments**

- **FR-014**: Users MUST be able to record a payment for every loan that is not paid, from the list and from its details. For a lent loan, this MUST be
  called recording that it was paid back.
- **FR-015**: A payment MUST have an account and a date, both required. The date MUST start with today and follow the rules for "Date borrowed", and
  MAY be before or after the due date, but MUST NOT be before the date of a personal loan. The account MUST start with that of the loan for a personal loan, and otherwise follow 003 FR-012.
- **FR-016**: For a scheduled loan, a payment MUST be exactly the amount of the earliest unpaid due date, and the form MUST show it without a field to
  change it. For a loan without due dates, the form MUST have a required amount field, in which the user enters what was actually paid. It MUST start
  empty, follow the rules for the amount of an entry (001 FR-003 and FR-024), and be at most what is left, which the form MUST show. Users MUST be able to
  record any number of such payments until nothing is left. A payment MUST be refused when what is left is no longer what the form showed when it was opened.
- **FR-017**: For a scheduled loan, payments MUST cover the due dates in order, the earliest first, in the order in which they were recorded and whatever their own dates are. The number of paid ones and the earliest unpaid due date MUST always
  follow from the payments that are saved and those already made before the loan was added. The latter MUST count as paid at the amount of the bill each, and
  MUST NOT change any balance or budget, or be listed as payments.

**Balances**

- **FR-018**: Borrowing MUST raise the balance of the chosen account by the amount, and lending MUST lower it, but only when the loan is dated today. A
  personal loan with an earlier date MUST NOT change any balance. For every valid date, the form MUST say before saving whether the amount will be added to the balance, taken from it, or not change it. A payment MUST lower the
  balance of its account for a loan that the user owes, and raise it for a loan that is owed to them, whatever the dates of the payment and the loan. Adding an installment loan
  MUST NOT change any balance.
- **FR-019**: Lending that changes a balance, and payments for loans that the user owes, MUST follow the rule that an account has enough money (003 FR-041).
  When a lent loan is edited, the limit is what the account would have without that loan, and an edit that takes no more from the same account than before MUST always be accepted.
  Editing a borrowed loan and deleting have no such limit.
- **FR-020**: The Total Balance MUST stay exactly the sum of the balances of all accounts. What is owed MUST NOT be part of it.
- **FR-021**: Borrowing, lending, and payments MUST NOT be income or expenses. They MUST be listed together with entries, transfers, and balance
  adjustments on the Income/Expense page and under "Recently added", in the same order and counted in the same limits, so that every change of a
  balance can be found. Borrowing and lending that did not change a balance MUST NOT be listed there, only in the history of the loan. Each MUST show what it is, the loan's name, the account, the amount with a plus or minus sign, and the date. They MUST be
  distinguishable by more than color, MUST NOT use the colors of income and expenses, and MUST be edited and deleted only on the Loans page. For the order,
  they have the time of day at which they were saved. After a loan is renamed, all of them MUST show its new name.
- **FR-022**: An account that a loan or payment uses is in use, so it MUST NOT be deleted (003 FR-005). The message MUST count these separately, and
  say that they have to be deleted on the Loans page first, or that a loan without payments can be given another account.

**Budgets**

- **FR-023**: In the form for a new or copied budget, every loan that the user owes and that has an unpaid due date within the chosen dates MUST be a
  planned expense by itself, with the sum of the unpaid amounts due within them. Payments that are overdue from before the first day MUST NOT be added. This MUST follow every change of the dates, except for loans that the
  user removed or whose amount they changed. Choosing another category for such a planned expense counts as removing the loan. A loan that the user chose themselves MUST keep their amount
  and MUST NOT be added a second time. Users MUST be able to change and remove these planned expenses like any other. A form for a saved budget
  MUST NOT add loans by itself, except when it is opened as in FR-045. When the loans that are due cannot be loaded, the form MUST say so with "Try again", keep everything
  entered, and not save until they are loaded.
- **FR-045**: On the Budget page, a current or upcoming budget MUST show every loan that the user owes, that has an unpaid due date within its dates, and that is
  not planned in it, with the amount of FR-023. A loan that is planned with less than that MUST NOT be pointed out. It MUST say that these are due and not planned, and have one button that opens the form for this budget with
  all of them filled in as planned expenses. Nothing MUST be saved until the user does so, and closing the form MUST ask for confirmation first only when the
  user changed something in it. The message MUST be neutral in color, and MUST be gone when nothing is due and not planned.
- **FR-024**: The dropdown of categories in the budget form MUST offer, after the expense categories, every loan that the user owes and that is not
  paid, whether or not it is due within the dates. When editing, loans that are already in the budget MUST be offered too. Each MUST be used at most once per
  budget. An installment loan MUST have the name of its store or lender, and a personal loan "<name>'s debt". When several loans would have the same name, each of them MUST also show its total and, for a borrowed loan, its date,
  everywhere in a budget. Those that are still the same MUST also be numbered in the order in which they were added. What is left to pay and the
  next due date MUST be shown with it.
- **FR-025**: Loans that are owed to the user MUST NOT be in a budget, and neither lending nor being paid back MUST change one.
- **FR-026**: Payments for loans that the user owes MUST count as spent in every budget whose dates include the date of the payment: for the loan's own category
  when it is planned, and otherwise as not planned (005 FR-013 and FR-014). Borrowed money MUST NOT count as income received.
- **FR-027**: In a copied budget, a loan with a payment due in the new period MUST get the amount of FR-023. A scheduled loan without one, and a loan that is
  paid or deleted, MUST be left out. A loan without due dates MUST keep its planned amount. When nothing is left of the planned expenses, the form
  MUST start with one empty one, like that for a new budget.
- **FR-028**: Everywhere in a budget, loans MUST come after the expense categories, in the order in which they were added, and otherwise look and behave like
  them, also in the overview on the home page (005 FR-028).

**Loans page**

- **FR-029**: The Loans page MUST list every loan with its name, whether it is an installment, borrowed, or lent, the earliest unpaid due date, how much of it is
  paid, and the total to be paid. For a scheduled loan, what is paid MUST be the number of payments, such as "3/12 paid". A loan without due dates MUST say
  "No due date" and show amounts instead, such as "₱200.00 of ₱500.00 paid". Loans that the user owes and loans that
  are owed to them MUST be distinguishable by more than color.
- **FR-030**: Overdue loans MUST be marked as overdue in words, and paid loans as paid. Overdue MUST NOT be shown in red, because the design rules keep red for
  other meanings.
- **FR-031**: Unpaid loans with the earliest due date MUST come first, then unpaid loans without one, and then paid loans. When these are the same, the one added
  last MUST come first.
- **FR-032**: Pressing a loan in the list MUST open its details, which MUST show:
  - everything entered for it, its total, what is paid, and what is left;
  - for a scheduled loan, every due date in order, with its amount and whether it is paid, unpaid, or overdue, and how many payments were already made
    before the loan was added, if any;
  - its history: every payment, and for a personal loan the borrowing or lending, each with its amount, date, and account, the latest first.
    Borrowing or lending that did not change the balance MUST say so.
- **FR-033**: Due dates and history MUST each show at most 100 at first and let users show 100 more at a time. The first 100 due dates
  shown MUST include the earliest unpaid one, with a way to show those before and after them.
- **FR-034**: Leaving the details MUST return to the list with focus on the same loan, or on the list if it is gone.
- **FR-035**: When there are no loans, the page MUST say so. Whenever loans are loaded, an "Add loan" button MUST be on the page and stay in reach while the list
  scrolls.

**Correcting**

- **FR-036**: Users MUST be able to edit a loan. Without payments, not counting those already made before it was added, they MUST be able to change everything but its kind, including whether a borrowed loan has scheduled payments,
  and the balances MUST follow. Whether the loan changes a balance (FR-018) MUST be decided again only when its date is changed. The form MUST then say before it is saved whether the loan will change the balance, keeps the change that it already made, has it
  undone, or still changes nothing. With payments, they MUST be able to change only its name, and the form MUST say why. This MUST be checked against what is saved at that moment.
- **FR-037**: Users MUST be able to delete any payment from the history after a confirmation that shows its amount, date, and account, and by how much the balance will change. The balance MUST change
  back by its amount. Payments MUST NOT be editable.
- **FR-038**: Users MUST be able to delete any loan after a confirmation that shows its name and by how much the balance of each account will change. Its payments MUST be
  deleted with it, and every change that it made to a balance MUST be undone. A budget that has the loan MUST keep its planned amount and
  name, and say that the loan was deleted.

**Home page**

- **FR-047**: The home page MUST show an overview of loans below that of the budget, with the same width. "Recently added" MUST be as high as both
  together when it is beside them, and below both otherwise.
- **FR-048**: The overview MUST show every loan that is not paid, whether it is an installment, borrowed, or lent, in the order of FR-031, so that the earliest unpaid
  due date is at the top. Each MUST have only its name, which of these it is, its earliest unpaid due date, the amount that is due then, and whether it is overdue. A loan
  without due dates MUST say "No due date" and show what is left instead. When all loans are paid, the overview MUST say so.
- **FR-049**: The overview MUST have a "See all" button that opens the Loans page. Without any loans, it MUST say so and offer to go to the Loans page
  instead. Loans MUST NOT be changed on the home page.
- **FR-050**: The size of the budget, the loans, and "Recently added" on the home page MUST depend only on the space that the page has for them, and never on
  their content. What does not fit in one MUST scroll inside it, below its heading and button, and with the keyboard too. The page itself MUST scroll only in a
  window that is too small for each of them to show some of its content, such as a narrow one, where they are below each other.

**General**

- **FR-039**: Loans and payments MUST remain after the app is closed and reopened. Every action MUST be applied fully or not at all, together with all of its changes of
  balances, also when the app stops during it. This includes deleting a loan with all of its payments.
- **FR-040**: Every balance, list, loan, and budget, on every page, MUST be up to date after a loan or payment is added, edited, or deleted, without the user
  refreshing it. Nothing may change when that is rejected, cancelled, or fails.
- **FR-041**: Loading, failures, and loans, payments, or accounts that no longer exist MUST be handled as on the other pages (003 FR-031, FR-039, and FR-040). An amount of ₱0.00
  MUST NOT be shown in place of one that could not be loaded.
- **FR-042**: Finished actions MUST be confirmed by a notification that shows only what happened and the loan's name, without amounts or accounts. As long as the loan
  exists, the notification MUST also have an icon button with a ">" that opens the details of that loan, on every page. The button MUST be usable with the mouse and the
  keyboard. It MUST NOT take focus by itself or keep the notification from disappearing after 5 seconds. If it has focus then, focus MUST move to the page.
- **FR-043**: Everything that exists when this feature is introduced MUST stay unchanged, with the same balances and budgets. This MUST need no action by the user.
  - It MUST be either fully applied or not applied. If it fails, nothing has changed, and every page MUST show the error and "Try again" as in 003 FR-017.
  - Older versions of the app cannot open the data afterwards. They MUST say so and leave it unchanged. The release notes MUST say this before users update.
- **FR-046**: Names and amounts of loans MUST NOT be written to logs. As everything else in Pocket, they stay on the device.
- **FR-044**: Everything in this feature MUST be fully usable at every window width from 360 pixels and window height from 480 pixels up, without horizontal scrolling,
  clipping, or unintended overlap, and with the keyboard alone. It MUST meet WCAG 2.1 level AA, follow the project's design rules, and work on Windows, macOS, and Linux.

### Changes to Earlier Features

All other rules of the earlier features still apply.

| Earlier rule | Now |
|---|---|
| 005 FR-001: "Budget" is the last page button in the navigation bar | "Loans" comes after it (FR-001) |
| 003 FR-006 and 004 FR-020: what a balance is calculated from | Also from borrowing, lending, and payments (FR-018) |
| 003 FR-005 and 004 FR-019: what makes an account in use | Also loans and payments (FR-022) |
| 003 FR-026 and FR-028, 004 FR-016: what the lists show | Also borrowing, lending, and payments (FR-021) |
| 003 Assumptions: loans and other debts are out of scope | They are what this feature adds. Loans are still not a type of account. |
| 001 FR-010 and FR-030: a notification has nothing to press | One about a loan has a button that opens the loan (FR-042) |
| 005 FR-009: a planned expense has one of the 9 expense categories | It can also have a loan that the user owes (FR-024) |
| 005 FR-012: the form for a new budget starts with one empty planned expense | It also has the loans that are due (FR-023) |
| 005 FR-020: what the Budget page shows for a budget | Also the loans that are due and not planned (FR-045) |
| 005 FR-013 and FR-014: only expenses count as spent | Payments for loans that the user owes count too (FR-026) |
| 005 FR-026: the budget overview and "Recently added" are equally high | "Recently added" is as high as the overviews of the budget and the loans together (FR-047) |
| 002 Edge Cases and 005 FR-026: the home page scrolls as a whole | Each part of it scrolls on its own (FR-050) |
| 005 FR-038: a copy has the planned expenses of the original | Those for loans follow the new dates (FR-027) |

### Key Entities

- **Loan**: Money that the user owes or is owed. Has a kind (installment, borrowed, or lent), the name of a store, lender, or person, and an amount.
  A borrowed or lent loan also has an account, a date, and whether it changed the balance of that account.
- **Schedule**: The number of payments, how many of them were already made when the loan was added, the interval, and the first due date of a loan. Every installment loan has one, a borrowed loan can have one, and a lent
  loan has none. The due dates and their amounts are calculated from it.
- **Payment**: Money that pays back one loan. Has an amount, a date, and an account.
- **Planned expense**: As in 005, but for either an expense category or a loan.

What is paid, left, and due next is always calculated from the loan and its payments, and never entered by the user.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 90% of users who have not used the feature before can add an installment loan and record its first payment without help, in under 2 minutes from the
  home page to the second confirmation, measured with at least 10 people who are told only what to achieve.
- **SC-002**: At least 90% of the same people can say within 10 seconds of opening the Loans page which payment is due next, and when.
- **SC-003**: In 100% of checks, every balance, the Total Balance, and what is paid and left of every loan are exactly what follows from what is saved. There is a check after
  each of at least 1,000 random changes that mix loans, payments, entries, transfers, and balance adjustments, and after a restart. In the same checks, every balance is exactly the
  sum of what the lists show for its account.
- **SC-004**: The payments of every scheduled loan, with those already made, add up to exactly its total, and every due date is right, for each interval and every first due date from January 1, 2024 to
  December 31, 2028.
- **SC-005**: In 100% of checks, a new budget has exactly the loans that the user owes with an unpaid due date within its dates, with exactly the amount due. A saved
  budget that has not ended shows exactly those of them that it does not plan.
- **SC-006**: 100% of attempts to save an invalid loan or payment are refused and change nothing, with a message for each field that needs fixing.
- **SC-007**: With 10,000 entries, 1,000 transfers, 20 accounts, 100 budgets, and 100 loans with 100 payments each, every change is shown within 1 second, and the home page is shown
  within 2 seconds of starting the app, measured as in 005 SC-006.
- **SC-008**: 100% of the entries, transfers, balance adjustments, accounts, balances, and budgets that existed before this feature are the same afterwards, in every value that users can see.

## Assumptions

- "Total payments" is the number of payments of the whole loan, including those already made before it was added.
- Payments already made are each assumed to have been the amount of the bill. Their dates and accounts are not asked for.
- A borrowed loan with scheduled payments is first due one interval after the date borrowed, because the form does not ask for a first due date.
- Scheduled payments are offered for "I borrowed" only, as described. A lent loan has no due date.
- An installment loan does not change a balance when it is added, because the store is paid by the lender and no account is asked for.
- A payment changes a balance whatever its date is, because it is recorded for a loan that is already in Pocket. What was paid back before that is not recorded as a payment.
- The account of a personal loan is required even when no balance changes, because its payments start with that account.
- "The dropdown" is that of the categories in the budget form. Loans are not offered as a category when logging an expense, because payments are recorded on the Loans page.
- "Me lending from someone" means "I borrowed", because it adds to the chosen account.
- A loan that the user borrowed is called "<name>'s debt" in a budget, with the name of the person it is from, as described.
- Pocket only records payments. It never makes them by itself when they are due, and does not send reminders.
- Interest, fees, and penalties are not calculated. For an installment loan, they are part of the bill.
- The project owner decided what notifications about loans show (FR-042), and the design rules say so.
