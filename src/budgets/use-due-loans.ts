import { useRef, useState } from "react";
import { listDueLoans } from "../api/commands";
import type { CommandResult, DateRange, DueLoan } from "../api/types";

/** Asks what is due in a range that the user fills in. Only the answer to the latest question counts. */
export function useDueLoans(onLoad: (dueLoans: DueLoan[]) => void) {
  const latest = useRef<Promise<CommandResult<DueLoan[]>> | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  return {
    /** Whether what is due in the latest range could not be loaded. */
    hasFailed,
    /** Returns whether they are filled in now. */
    async load(range: DateRange): Promise<boolean> {
      const request = listDueLoans(range);
      latest.current = request;
      const result = await request;
      if (latest.current !== request) {
        return false;
      }
      setHasFailed(!result.ok);
      if (result.ok) {
        onLoad(result.value);
      }
      return result.ok;
    },
    /** For when it is known without asking. */
    forget() {
      latest.current = null;
      setHasFailed(false);
    },
    /** The latest answer, also when it is still on its way. Null when nothing had to be asked. */
    readLatest: () => latest.current,
  };
}
