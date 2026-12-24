import { useEffect, useState } from "react";
import type { DayView, LimbView, PlaceChoice } from "../../present/contract.ts";
import { areaOf } from "../../present/place-text.ts";
import { Arrow } from "../board/results.tsx";
import { DateField, Panel, Retry } from "../parts/controls.tsx";
import { PlaceField } from "../parts/place-field.tsx";
import { addDays, partsOf } from "../state/dates.ts";
import { useAnswer, useUi } from "../ui.tsx";

const LIMBS = ["tithi", "nakshatra", "yoga", "karana"] as const;

/** The panchangam of one day at one place, with both days side by side (TIME-005). */
export function DayScreen({
  place,
  date,
  today,
  onDate,
  onPlace,
}: {
  readonly place: PlaceChoice;
  readonly date: string;
  readonly today: string;
  onDate(date: string): void;
  onPlace(place: PlaceChoice): void;
}) {
  const { words, engine } = useUi();
  const area = areaOf(place);
  const {
    value: day,
    failed,
    retry,
  } = useAnswer(`${place.id} ${date}`, () => engine.day(place, date));

  return (
    <div className="day-screen">
      <h1>{words.day.title}</h1>
      <div className="bar day-steps">
        <button
          type="button"
          className="step"
          aria-label={words.day.previous}
          onClick={() => onDate(addDays(date, -1))}
        >
          <Arrow back />
        </button>
        {date === today ? (
          <strong>{words.day.today}</strong>
        ) : (
          <button type="button" className="quiet" onClick={() => onDate(today)}>
            {words.day.today}
          </button>
        )}
        <button
          type="button"
          className="step"
          aria-label={words.day.next}
          onClick={() => onDate(addDays(date, 1))}
        >
          <Arrow />
        </button>
      </div>
      <p className="day-place">
        <span lang={place.nameLanguage}>{place.name}</span>
        {area && `, ${area}`}
      </p>
      {failed && <Retry onRetry={retry} />}
      <div aria-live="polite">
        {day ? <Day day={day} date={date} isToday={date === today} /> : <DayWaiting />}
      </div>
      <OtherDay date={date} place={place} onDate={onDate} onPlace={onPlace} />
    </div>
  );
}

function DayWaiting() {
  const { words } = useUi();
  return <p className="day-waiting">{words.loading}</p>;
}

function Day({
  day,
  date,
  isToday,
}: {
  readonly day: DayView;
  readonly date: string;
  readonly isToday: boolean;
}) {
  const { words } = useUi();
  const now = useNow(isToday);
  const { day: number, month, year } = partsOf(date);
  return (
    <>
      <div className="two-days">
        <section className="page-pair is-calendar" aria-label={words.day.calendarDay}>
          <span className="pair-kind">{words.day.calendarDay}</span>
          <span className="page-weekday">{day.calendarWeekday}</span>
          <span className="page-day">{number}</span>
          <span className="page-month">{`${words.months[month - 1]} ${year}`}</span>
        </section>
        <section className="page-pair is-tamil" aria-label={words.day.tamilDay}>
          <span className="pair-kind">{words.day.tamilDay}</span>
          <span className="page-weekday">{day.tamilWeekday}</span>
          <TamilDate text={day.tamilDate} />
        </section>
      </div>
      <p className="day-begins">
        {day.daysDiffer
          ? words.day.stillBefore(day.tamilWeekday, day.calendarWeekday)
          : words.day.beginsAt(day.sunrise)}
      </p>
      <dl className="sun-times">
        <div>
          <dt>{words.day.sunrise}</dt>
          <dd>{day.sunrise}</dd>
        </div>
        <div>
          <dt>{words.day.sunset}</dt>
          <dd>{day.sunset}</dd>
        </div>
      </dl>
      <dl className="limbs">
        {LIMBS.map((limb) => (
          <div key={limb} className="limb">
            <dt>{words.day.limbs[limb]}</dt>
            {day[limb].map((view) => (
              <Limb key={view.startUtc} view={view} now={now} />
            ))}
          </div>
        ))}
      </dl>
      {day.facts.length > 0 && (
        <Panel title={words.day.facts}>
          {day.facts.map((fact) => (
            <p key={fact.id}>{fact.text}</p>
          ))}
        </Panel>
      )}
    </>
  );
}

/** "Margazhi 9" with its number as large as the number of the calendar day. */
function TamilDate({ text }: { readonly text: string }) {
  const found = /^(.*?)\s*(\d{1,2})$/.exec(text);
  if (!found) return <span className="page-month">{text}</span>;
  return (
    <>
      <span className="page-day">{found[2]}</span>
      <span className="page-month">{found[1]}</span>
    </>
  );
}

function Limb({ view, now }: { readonly view: LimbView; readonly now: number | undefined }) {
  const { words } = useUi();
  const running = now !== undefined && now >= view.startUtc && now < view.endUtc;
  const part = running ? (now - view.startUtc) / (view.endUtc - view.startUtc) : 0;
  return (
    <dd className={running ? "is-running" : ""}>
      <strong>{view.name}</strong>
      {running && <span className="now">{words.day.now}</span>}
      <span>{view.span}</span>
      {running && (
        <svg className="run" viewBox="0 0 100 2" preserveAspectRatio="none" aria-hidden="true">
          <rect width="100" height="2" className="run-all" />
          <rect width={100 * part} height="2" className="run-done" />
        </svg>
      )}
    </dd>
  );
}

/** The present moment, once a minute, or nothing on a day that is not today. */
function useNow(wanted: boolean): number | undefined {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!wanted) return;
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [wanted]);
  return wanted ? now : undefined;
}

function OtherDay({
  date,
  place,
  onDate,
  onPlace,
}: {
  readonly date: string;
  readonly place: PlaceChoice;
  onDate(date: string): void;
  onPlace(place: PlaceChoice): void;
}) {
  const { words } = useUi();
  const [draft, setDraft] = useState<PlaceChoice | undefined>(place);
  const [shown, setShown] = useState(place);
  if (shown !== place) {
    setShown(place);
    setDraft(place);
  }
  return (
    <Panel title={words.day.otherDay}>
      <div className="pair">
        <DateField label={words.day.date} value={date} onChange={(iso) => iso && onDate(iso)} />
        <PlaceField
          label={words.field.place}
          value={draft}
          onChange={(next) => {
            setDraft(next);
            if (next) onPlace(next);
          }}
        />
      </div>
    </Panel>
  );
}
