import type { Account } from "../api/types";
import { Balance } from "../components/Balance";
import { ListRow } from "../components/ListRow";
import { RowActions } from "../components/RowActions";
import { ACCOUNT_TYPES } from "./describe-account";

interface AccountRowProps {
  account: Account;
  onEdit: (account: Account) => void;
  onDelete: (account: Account) => void;
}

export function AccountRow({ account, onEdit, onDelete }: AccountRowProps) {
  const { label, icon } = ACCOUNT_TYPES[account.accountType];

  return (
    <ListRow icon={icon}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="font-medium wrap-anywhere">{account.name}</p>
        <Balance centavos={account.balanceCentavos} className="font-medium" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="text-sm text-faded">{label}</p>
        <RowActions
          details={`${account.name}, ${label}`}
          onEdit={() => onEdit(account)}
          onDelete={() => onDelete(account)}
        />
      </div>
    </ListRow>
  );
}
