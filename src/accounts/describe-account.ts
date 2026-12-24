import type { Account, AccountType } from "../api/types";
import { formatPesos } from "../format/peso";

interface AccountTypeDescription {
  label: string;
  /** The path of its icon, for `LineIcon`. */
  icon: string;
}

export const ACCOUNT_TYPES: Record<AccountType, AccountTypeDescription> = {
  // A banknote
  cash: {
    label: "Cash",
    icon: "M1.75 4.25h12.5v7.5H1.75zM8 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  },
  // A phone
  eWallet: {
    label: "E-wallet",
    icon: "M5 1.75h6a1 1 0 0 1 1 1v10.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V2.75a1 1 0 0 1 1-1zM7.25 12h1.5",
  },
  // A building with columns
  bank: {
    label: "Bank",
    icon: "M2 6 8 2.25 14 6zM3.75 6v5.5M6.5 6v5.5M9.5 6v5.5M12.25 6v5.5M2 13.75h12",
  },
};

/** Names an account together with what it has, such as "Wallet, Cash, ₱500.00". */
export function describeAccount({ name, accountType, balanceCentavos }: Account): string {
  return `${name}, ${ACCOUNT_TYPES[accountType].label}, ${formatPesos(balanceCentavos)}`;
}

export function findAccountName(accounts: Account[], id: number): string {
  // Rust never sends an entry without its account
  return accounts.find((account) => account.id === id)?.name ?? "";
}

/** In the order shown. */
export const ACCOUNT_TYPE_CHOICES = (["cash", "eWallet", "bank"] as const).map((key) => ({
  key,
  label: ACCOUNT_TYPES[key].label,
}));
