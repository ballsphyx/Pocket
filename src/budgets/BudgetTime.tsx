import { Fragment } from "react";
import type { Budget } from "../api/types";
import { describeTime } from "./describe-budget";

/** When a budget is, and how long a current one still goes on. */
export function BudgetTime({ budget }: { budget: Budget }) {
  return (
    <p className="text-sm text-faded">
      {describeTime(budget).map((text, index) => (
        <Fragment key={text}>
          {index > 0 && " · "}
          <span>{text}</span>
        </Fragment>
      ))}
    </p>
  );
}
