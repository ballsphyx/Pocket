# Pocket

A desktop app for logging your income, expenses, transfers between accounts, and loans in Philippine pesos. It
keeps everything on your own computer.

Pocket opens on a home page with your Total Balance, the balances of your first 4 accounts, and the 10
entries, transfers, balance adjustments, and loan payments you added last. With a budget for today, it also shows how that is
going, and with loans, every one that is not paid yet, with the earliest due date at the top. Press the card of an account to go to it. The navigation bar on the
left opens the other pages:

- **Accounts**: add an account for your cash, each e-wallet, and each bank account. You need one before you
  can log anything. If you lost track, edit the account and enter the balance it really has. Pocket records the
  difference as a balance adjustment. An account can be deleted once no entry, transfer, balance adjustment, loan,
  or loan payment uses it.
- **Income/Expense**: log, edit, and delete income and expenses, each in one account. With two accounts or
  more, you can also log a transfer from one to another, which does not change your Total Balance. Balance
  adjustments are listed here too. Deleting one undoes it.
- **Budget**: plan what you want to spend in each category from one date to another, such as a month from today, and
  compare it with the income and expenses you log on those days. You can edit and delete a budget, or copy it to
  the time right after it. A budget never changes your entries or balances.
- **Loans**: keep track of what you pay in installments, what you borrowed, and what you lent. Each loan shows
  what is left and when the next payment is due, and opens to every due date and payment. Money that you borrow
  or lend today, and every payment, changes the balance of the account that you choose. What you owe can be
  planned in a budget, and payments due on its days are filled in for you.

The Pocket name at the top of the bar takes you back home, and the button beside it collapses the bar to
icons. In a narrow window, the button is in the upper right corner, and the bar covers the whole window.

Two toggles at the bottom of the bar change how the whole app looks. The first says "Dark Mode" or "Light Mode",
whichever is on, and switches to the other. "Sakura Mode" below it adds pink to either one. In the bar of icons, they are
the moon or sun and the cherry blossom. Pocket opens in the look that you chose last.

If you used Pocket before it had accounts, read the [release notes](CHANGELOG.md) before you update.

Pocket runs on Windows, macOS, and Linux. It is built with Tauri, Rust, React, and SQLite.

## Set up

You need:

- Rust stable
- Node.js 24 or later, with npm
- [Tauri's system packages](https://v2.tauri.app/start/prerequisites/) for your operating system

Then install the other packages:

```bash
npm install
```

## Run

```bash
npm run tauri dev
```

To try the app without touching your real entries, keep them in another folder:

```bash
POCKET_DATA_DIR=/path/to/an/empty/folder npm run tauri dev
```

Only debug and test builds read `POCKET_DATA_DIR`. A release build always uses the app's own data
folder, where everything is saved in `pocket.db`.

To build the app for release:

```bash
npm run tauri build
```

## Test

| Command | What it checks |
|---|---|
| `npm run typecheck` | TypeScript types |
| `npm test` | The frontend, with Rust's answers replaced by examples |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Rust rules, including no `unwrap()` outside tests |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Rust, including the commands and the database |
| `npm run test:e2e` | The whole app: builds a test version and uses it as a person would |

The end-to-end tests open the app's window on your screen, one at a time, and close each before
opening the next. Leave the window alone while they run. They keep their entries in
`tests/e2e/.data`, never in your own data folder.

To test another build, such as an optimized one, set `POCKET_E2E_APP` to its path. The start time then has
to stay under 2 seconds. The [home page quickstart](specs/002-home-page/quickstart.md#start-time) shows how.

On Linux without a screen, use a virtual one: `xvfb-run --auto-servernum npm run test:e2e`.

GitHub Actions runs every check on all three systems. It also confirms that a release build does not
contain the test driver.

## Find your way around

| Folder | Contents |
|---|---|
| `src/` | The React pages. They show data and collect input, and leave every rule to Rust |
| `src-tauri/src/` | The rules for accounts, entries, transfers, balance adjustments, budgets, loans, and the look, the database, the window, and the commands that the pages call |
| `public/` | The script that makes the page dark or light before it is drawn |
| `src-tauri/tests/` | Rust tests that call the commands |
| `tests/e2e/` | End-to-end tests |
| `tests/fixtures/` | Examples that keep the Rust and TypeScript types the same |
| `Designs/` | The rules for how the app looks, in `design.md`, and the images they are based on |
| `specs/` | What each feature must do, and why it is built this way |

The project's rules for code and tests are in
[.specify/memory/constitution.md](.specify/memory/constitution.md).
