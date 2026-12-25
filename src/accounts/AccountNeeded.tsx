import { Button } from "../components/Button";

/** Shown instead of the fields of a form that needs an account when there is none. */
export function AccountNeeded({ onGoToAccounts }: { onGoToAccounts: () => void }) {
  return (
    <>
      <p>You need an account first. Add one on the Accounts page.</p>
      <Button variant="primary" onClick={onGoToAccounts}>
        Go to Accounts
      </Button>
    </>
  );
}
