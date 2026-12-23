# Contract: Tauri Commands

> **Changed by [Accounts and Transfers](../../003-manage-accounts/contracts/tauri-commands.md) (003):** `Overview` also
> has the accounts, `entries` and `recentlyAdded` also hold transfers, and there are three more commands.

This adds one field to `Overview` in the
[001 command contract](../../001-log-income-expenses/contracts/tauri-commands.md). Everything else there,
including all five commands and their guarantees, still applies.

```ts
interface Overview {
  entries: Entry[];        // unchanged: newest first by date and time, up to `limit`
  hasMore: boolean;        // unchanged
  recentlyAdded: Entry[];  // new: the 10 entries added last, last added first
  balanceCentavos: number; // unchanged
}
```

## Guarantees

- `recentlyAdded` holds 10 entries, or all of them when there are fewer.
- It does not depend on `limit` or on any entry's date and time.
- Editing an entry changes its values in `recentlyAdded`, but not its place. Deleting one makes room for
  the next.
- It is read from the same point in time as `entries` and `balanceCentavos`.
