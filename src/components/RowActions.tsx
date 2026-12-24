import { Button } from "./Button";
import { LineIcon } from "./LineIcon";
import { Tooltip } from "./Tooltip";

const ACTION_ICONS = {
  /** A pencil. */
  Edit: "M10.5 3 13 5.5 5.5 13 2.5 13.5 3 10.5ZM9 4.5 11.5 7",
  /** Two overlapping sheets. */
  Copy: "M6 5.5h7.5v8H6zM10.5 5.5v-3H3v8h3",
  /** A trash can. */
  Delete: "M2.5 4.5h11M6 4.5v-2h4v2M4 4.5l.5 9h7l.5-9M6.75 7.5v3.5M9.25 7.5v3.5",
};

interface RowActionsProps {
  /** Which row the buttons are for. Every row has the same ones, so their names say it. */
  details: string;
  /** Without an action, its button is not shown. */
  onEdit?: () => void;
  onCopy?: () => void;
  onDelete?: () => void;
}

/** What can be done with one item of a list. */
export function RowActions({ details, onEdit, onCopy, onDelete }: RowActionsProps) {
  return (
    <div className="-mx-2.5 flex">
      {onEdit && <RowAction action="Edit" details={details} onClick={onEdit} />}
      {onCopy && <RowAction action="Copy" details={details} onClick={onCopy} />}
      {onDelete && <RowAction action="Delete" details={details} onClick={onDelete} />}
    </div>
  );
}

interface RowActionProps {
  action: keyof typeof ACTION_ICONS;
  details: string;
  onClick: () => void;
}

function RowAction({ action, details, onClick }: RowActionProps) {
  return (
    <Tooltip text={action} side="belowFromRight">
      <Button variant="plainIcon" accessibleName={`${action} ${details}`} onClick={onClick}>
        <LineIcon path={ACTION_ICONS[action]} className="size-5" />
      </Button>
    </Tooltip>
  );
}
