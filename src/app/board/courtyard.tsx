import type { WindowView } from "../../present/contract.ts";
import { partsOf } from "../state/dates.ts";
import { useUi } from "../ui.tsx";

/** The date in the middle of the board, like a page of a tear-off calendar. */
export function DatePage({ window }: { readonly window: WindowView }) {
  const { words } = useUi();
  const { year, month, day, weekday } = partsOf(window.date);
  return (
    <div className="page" key={window.id}>
      <span className="page-weekday">{words.weekdays[weekday]}</span>
      <span className="page-day">{day}</span>
      <span className="page-month">{`${words.months[month - 1]} ${year}`}</span>
      <span className="page-time">{window.start}</span>
    </div>
  );
}

export function OpenCourtyard({
  title,
  text,
  busy = false,
}: {
  readonly title: string;
  readonly text?: string | undefined;
  readonly busy?: boolean;
}) {
  return (
    <div className={`page ${busy ? "is-busy" : ""}`}>
      <span className="page-title">{title}</span>
      {text && <span className="page-text">{text}</span>}
    </div>
  );
}
