import type { WindowView } from "../../present/contract.ts";
import { partsOf, wallClock } from "../state/dates.ts";
import { useUi } from "../ui.tsx";

/** The colour of the sky over the courtyard says at a glance when in the day a window begins. */
function skyAt(hour: number): "night" | "dawn" | "day" | "dusk" {
  if (hour < 5 || hour >= 19) return "night";
  if (hour < 8) return "dawn";
  return hour < 17 ? "day" : "dusk";
}

/** The date in the middle of the board, like a page of a tear-off calendar. */
export function DatePage({ window, zone }: { readonly window: WindowView; readonly zone: string }) {
  const { words } = useUi();
  const { hour } = wallClock(window.startUtc, zone);
  const { year, month, day, weekday } = partsOf(window.date);
  return (
    <div className={`page sky-${skyAt(hour)}`} key={window.id}>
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
    <div className={`page sky-open ${busy ? "is-busy" : ""}`}>
      <span className="page-title">{title}</span>
      {text && <span className="page-text">{text}</span>}
    </div>
  );
}
