import type { ReactNode } from "react";
import { LineIcon } from "./LineIcon";

interface ListRowProps {
  /** The path of the icon at its start. */
  icon: string;
  iconColor?: string;
  children: ReactNode;
}

/** One item of a list, with an icon at its start. The same in every list. */
export function ListRow({ icon, iconColor = "text-ink", children }: ListRowProps) {
  return (
    <li className="flex gap-3 py-4">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-control glass"
      >
        <LineIcon path={icon} className={`size-4 ${iconColor}`} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </li>
  );
}
