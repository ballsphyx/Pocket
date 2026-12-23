import { type Ref, useState } from "react";
import type { Account, AccountInput, CommandError } from "../api/types";
import { ChoiceSwitch } from "../components/ChoiceSwitch";
import { Form } from "../components/Form";
import { TextField } from "../components/TextField";
import { type FormHandle, useForm } from "../components/use-form";
import { ACCOUNT_TYPE_CHOICES } from "./describe-account";

const EMPTY_INPUT: AccountInput = { name: "", accountType: null };

interface AccountFormProps {
  /** The account to edit. Without one, the form is for a new account. */
  account?: Account;
  /** Saves the values, and returns the error if that fails. */
  onSave: (input: AccountInput) => Promise<CommandError | null>;
  /** Adds a "Cancel" button. */
  onCancel?: () => void;
  ref?: Ref<FormHandle>;
}

export function AccountForm({ account, onSave, onCancel, ref }: AccountFormProps) {
  const [startInput] = useState<AccountInput>(
    account ? { name: account.name, accountType: account.accountType } : EMPTY_INPUT,
  );
  const [values, setValues] = useState(startInput);
  const form = useForm({
    startInput,
    readInput: () => values,
    onSave,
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
    </Form>
  );
}
