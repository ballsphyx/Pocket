import { type Ref, useState } from "react";
import type { Account, AccountEdit, AccountInput, CommandError } from "../api/types";
import { AmountField } from "../components/AmountField";
import { ChoiceSwitch } from "../components/ChoiceSwitch";
import { Form } from "../components/Form";
import { TextField } from "../components/TextField";
import { type FormHandle, useForm } from "../components/use-form";
import { formatAmount } from "../format/peso";
import { ACCOUNT_TYPE_CHOICES } from "./describe-account";

/** What this form keeps, whether the account is new or saved. Only a saved one shows its balance. */
type FormValues = AccountInput & Pick<AccountEdit, "balance">;

const EMPTY_VALUES: FormValues = { name: "", accountType: null, balance: "" };

/** The account that the form is for, and what saves its values and returns the error if that fails. */
export type AccountToSave =
  | { account?: undefined; onSave: (input: AccountInput) => Promise<CommandError | null> }
  /** `account` is as it was when the form opened. */
  | { account: Account; onSave: (input: AccountEdit) => Promise<CommandError | null> };

type AccountFormProps = AccountToSave & {
  /** Adds a "Cancel" button. */
  onCancel?: () => void;
  ref?: Ref<FormHandle>;
};

/** The form for a new account or, when it is given an account, for editing that one. */
export function AccountForm({ onCancel, ref, ...toSave }: AccountFormProps) {
  const { account } = toSave;
  const [startValues] = useState(() => (account ? readFormValues(account) : EMPTY_VALUES));
  const [values, setValues] = useState(startValues);
  const form = useForm({
    startInput: startValues,
    readInput: () => values,
    onSave: ({ balance, ...input }) =>
      toSave.account
        ? toSave.onSave({
            ...input,
            balance,
            shownBalanceCentavos: toSave.account.balanceCentavos,
          })
        : toSave.onSave(input),
    discardMessage: account
      ? "The account will stay as it was before you opened it."
      : "The new account will not be saved.",
    ref,
  });

  return (
    <Form state={form} saveLabel={account ? "Save changes" : "Save account"} onCancel={onCancel}>
      <TextField
        label="Name"
        required
        hint={
          account
            ? undefined
            : "A new account starts at ₱0.00. To add money you already have, log it as income."
        }
        value={values.name}
        onChange={(name) => {
          setValues({ ...values, name });
          form.clearFieldMessages("name");
        }}
        error={form.fieldMessages.name}
      />
      <ChoiceSwitch
        label="Type"
        required
        choices={ACCOUNT_TYPE_CHOICES}
        value={values.accountType}
        onChange={(accountType) => {
          setValues({ ...values, accountType });
          form.clearFieldMessages("accountType");
        }}
        error={form.fieldMessages.accountType}
      />
      {account && (
        <AmountField
          label="Balance"
          required
          hint="If you change this, the difference is recorded as a balance adjustment, not as income or an expense."
          value={values.balance}
          onChange={(balance) => {
            setValues({ ...values, balance });
            form.clearFieldMessages("accountBalance");
          }}
          onPasteRefused={(message) => form.showFieldMessage("accountBalance", message)}
          error={form.fieldMessages.accountBalance}
        />
      )}
    </Form>
  );
}

function readFormValues({ name, accountType, balanceCentavos }: Account): FormValues {
  return { name, accountType, balance: formatAmount(balanceCentavos) };
}
