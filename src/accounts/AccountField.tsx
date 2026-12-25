import type { Account } from "../api/types";
import { SelectField } from "../components/SelectField";
import { formatPesos } from "../format/peso";

interface AccountFieldProps {
  label: string;
  accounts: Account[];
  /** The chosen account, or null for none. */
  accountId: number | null;
  onChange: (accountId: number | null) => void;
  error?: string;
}

/** Chooses an account, each with what is in it. */
export function AccountField({ label, accounts, accountId, onChange, error }: AccountFieldProps) {
  return (
    <SelectField
      label={label}
      placeholder="Choose an account"
      required
      // The options of a field are known by text, and accounts by number
      options={accounts.map(({ id, name, balanceCentavos }) => ({
        key: String(id),
        label: `${name} (${formatPesos(balanceCentavos)})`,
      }))}
      value={accountId === null ? null : String(accountId)}
      onChange={(key) => onChange(key === null ? null : Number(key))}
      error={error}
    />
  );
}

/** With one account there is nothing to choose, so a new form starts with it. */
export function findOnlyAccountId(accounts: Account[]): number | null {
  return accounts.length === 1 ? (accounts[0]?.id ?? null) : null;
}

/** Another window can delete a chosen account while a form is open. */
export function keepExisting(accounts: Account[], accountId: number | null): number | null {
  return accounts.some(({ id }) => id === accountId) ? accountId : null;
}
