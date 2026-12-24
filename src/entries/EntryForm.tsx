import { type Ref, useRef, useState } from "react";
import type {
  Account,
  Categories,
  CommandError,
  EditableEntry,
  EntryInput,
  Field,
} from "../api/types";
import { AmountField } from "../components/AmountField";
import { ChoiceSwitch } from "../components/ChoiceSwitch";
import { DateTimeField, type DateTimeFieldHandle } from "../components/DateTimeField";
import { ErrorMessage } from "../components/ErrorMessage";
import { Form } from "../components/Form";
import { SelectField } from "../components/SelectField";
import { TextField } from "../components/TextField";
import { type FormHandle, useForm } from "../components/use-form";
import { formatAmount, formatPesos } from "../format/peso";
import { TYPE_LABELS } from "./describe-entry";

/** The values this form keeps. The date and time stay in their own field until saving. */
type FormValues = Omit<EntryInput, "date" | "time">;

const EMPTY_INPUT: EntryInput = {
  entryType: "expense",
  amount: "",
  category: null,
  accountId: null,
  toAccountId: null,
  note: "",
  date: "",
  time: "",
};

/** A saved entry can only change between these. */
const ENTRY_TYPES: EntryInput["entryType"][] = ["expense", "income"];

interface EntryFormProps {
  categories: Categories;
  accounts: Account[];
  /** The entry to edit. Without one, the form is for a new entry. */
  entry?: EditableEntry;
  /** Saves the values, and returns the error if that fails. */
  onSave: (input: EntryInput) => Promise<CommandError | null>;
  /** Adds a "Cancel" button. */
  onCancel?: () => void;
  ref?: Ref<FormHandle>;
}

/** The form for a new entry or transfer or, when it is given an entry, for editing that one. */
export function EntryForm({ categories, accounts, entry, onSave, onCancel, ref }: EntryFormProps) {
  const [startInput] = useState(() =>
    entry ? readEntryInput(entry) : { ...EMPTY_INPUT, accountId: findOnlyAccountId(accounts) },
  );
  const { date, time, ...startValues } = startInput;
  const [values, setValues] = useState<FormValues>(startValues);
  const dateTimeField = useRef<DateTimeFieldHandle>(null);
  const [switchMessage, setSwitchMessage] = useState("");
  const isTransfer = values.entryType === "transfer";
  const canTransfer = accounts.length >= 2;

  // Another window can delete a chosen account while the form is open
  const keepExisting = (chosen: number | null) =>
    accounts.some(({ id }) => id === chosen) ? chosen : null;
  const accountId = keepExisting(values.accountId);
  const toAccountId = keepExisting(values.toAccountId);

  const form = useForm<EntryInput>({
    startInput,
    readInput: () => ({
      ...values,
      accountId,
      toAccountId,
      ...(dateTimeField.current?.read() ?? { date, time }),
    }),
    onSave,
    discardMessage: entry
      ? `The ${isTransfer ? "transfer" : "entry"} will stay as it was before you opened it.`
      : `The new ${isTransfer ? "transfer" : "entry"} will not be saved.`,
    ref,
  });
  const { fieldMessages } = form;

  // What a saved expense or transfer already takes from an account can stay, even when nothing is left
  const alreadyTakesFrom = entry && entry.entryType !== "income" ? entry.accountId : null;
  const emptyMessage =
    values.entryType === "income" || accountId === alreadyTakesFrom
      ? null
      : accounts.find(({ id }) => id === accountId)?.emptyMessage;

  function changeValues(field: Field, changes: Partial<FormValues>) {
    setValues((current) => ({ ...current, ...changes }));
    form.clearFieldMessages(field);
  }

  /** The account stays, and becomes the one a transfer comes from or the other way round. */
  function changeType(entryType: EntryInput["entryType"]) {
    changeValues("category", { entryType, category: null, toAccountId: null });
    if ((entryType === "transfer") !== isTransfer) {
      form.clearFieldMessages("account", "toAccount");
      setSwitchMessage(
        entryType === "transfer"
          ? "Now asks for the accounts the money moves from and to, and no category."
          : "Now asks for a category and one account.",
      );
    }
    if (entryType === "income") {
      // Income needs no money in the account
      form.clearFieldMessages("balance", ...(accountId === null ? [] : ["account" as const]));
    }
  }

  const accountOptions = accounts.map(describeAccountOption);

  return (
    <Form
      state={form}
      saveLabel={`Save ${entry ? "changes" : TYPE_LABELS[values.entryType].toLowerCase()}`}
      onCancel={onCancel}
    >
      {entry?.entryType === "transfer" ? (
        fieldMessages.entryType !== undefined && (
          <ErrorMessage>{fieldMessages.entryType}</ErrorMessage>
        )
      ) : (
        <ChoiceSwitch
          label="Type"
          choices={(entry ? ENTRY_TYPES : [...ENTRY_TYPES, "transfer" as const]).map((key) => ({
            key,
            label: TYPE_LABELS[key],
            isDisabled: key === "transfer" && !canTransfer,
          }))}
          value={values.entryType}
          onChange={changeType}
          hint={
            entry || canTransfer ? undefined : "To log a transfer, you need at least two accounts."
          }
          error={fieldMessages.entryType}
        />
      )}
      {/* Focus stays on the chosen type, so only this says that the fields after it have changed */}
      <p aria-live="polite" className="sr-only">
        {switchMessage}
      </p>
      <AmountField
        label="Amount"
        required
        value={values.amount}
        onChange={(amount) => {
          changeValues("amount", { amount });
          form.clearFieldMessages("balance");
        }}
        onPasteRefused={(message) => form.showFieldMessage("amount", message)}
        error={fieldMessages.amount ?? fieldMessages.balance}
      />
      {values.entryType !== "transfer" && (
        <SelectField
          label="Category"
          placeholder="Choose a category"
          required
          options={categories[values.entryType]}
          value={values.category}
          onChange={(category) => changeValues("category", { category })}
          error={fieldMessages.category}
        />
      )}
      <SelectField
        label={isTransfer ? "From" : "Account"}
        placeholder="Choose an account"
        required
        options={accountOptions}
        value={writeAccountKey(accountId)}
        onChange={(key) => {
          changeValues("account", { accountId: readAccountKey(key) });
          form.clearFieldMessages("balance");
        }}
        error={emptyMessage ?? fieldMessages.account}
      />
      {isTransfer && (
        <SelectField
          label="To"
          placeholder="Choose an account"
          required
          options={accountOptions}
          value={writeAccountKey(toAccountId)}
          onChange={(key) => changeValues("toAccount", { toAccountId: readAccountKey(key) })}
          error={fieldMessages.toAccount}
        />
      )}
      <TextField
        label="Note"
        hint="Up to 500 characters."
        multiline
        value={values.note}
        onChange={(note) => changeValues("note", { note })}
        error={fieldMessages.note}
      />
      <DateTimeField
        ref={dateTimeField}
        initialValue={{ date, time }}
        hint={
          entry
            ? "Leave both empty to keep the current date and time."
            : "Leave both empty to use the time of saving."
        }
        onChange={() => form.clearFieldMessages("dateTime")}
        error={fieldMessages.dateTime}
      />
    </Form>
  );
}

/** With one account there is nothing to choose, so a new entry starts with it. */
function findOnlyAccountId(accounts: Account[]): number | null {
  return accounts.length === 1 ? (accounts[0]?.id ?? null) : null;
}

function describeAccountOption({ id, name, balanceCentavos }: Account) {
  return { key: String(id), label: `${name} (${formatPesos(balanceCentavos)})` };
}

/** The options of a field are known by text, and accounts by number. */
function writeAccountKey(id: number | null): string | null {
  return id === null ? null : String(id);
}

function readAccountKey(key: string | null): number | null {
  return key === null ? null : Number(key);
}

/** What the form shows for a saved entry. */
function readEntryInput(entry: EditableEntry): EntryInput {
  const [date = "", time = ""] = entry.occurredAt.split("T");
  return {
    entryType: entry.entryType,
    amount: formatAmount(entry.amountCentavos),
    category: entry.category,
    accountId: entry.accountId,
    toAccountId: entry.toAccountId,
    note: entry.note ?? "",
    date,
    time,
  };
}
