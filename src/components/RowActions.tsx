import { Button } from "./Button";

interface RowActionsProps {
  /** Which row the buttons are for. Every row has the same two, so their names say it. */
  details: string;
  /** Without an action, its button is not shown. */
  onEdit?: () => void;
  onDelete?: () => void;
}

/** What can be done with one item of a list. */
export function RowActions({ details, onEdit, onDelete }: RowActionsProps) {
  return (
    <div className="-mx-3 flex">
      {onEdit && (
        <Button variant="quiet" accessibleName={`Edit ${details}`} onClick={onEdit}>
          Edit
        </Button>
      )}
      {onDelete && (
        <Button variant="quiet" accessibleName={`Delete ${details}`} onClick={onDelete}>
          Delete
        </Button>
      )}
    </div>
  );
}
