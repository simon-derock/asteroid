import { useState } from "react";
import type { BirthInput, ChartView, DayView } from "../../present/contract.ts";
import { Panel, Retry } from "../parts/controls.tsx";
import { People } from "../parts/people.tsx";
import { partsOf } from "../state/dates.ts";
import {
  deleteAllCharts,
  deleteChart,
  deviceStore,
  type SavedChart,
  saveChart,
  savedCharts,
} from "../state/storage.ts";
import { useAnswer, useUi } from "../ui.tsx";
import type { Words } from "../words/index.ts";
import { BirthForm, TimeChoice } from "./birth-form.tsx";
import { Dasa } from "./dasa.tsx";
import { Charts, HouseTable, MeetingTable, PieceTable } from "./sheet.tsx";

const LIMBS = ["tithi", "nakshatra", "yoga", "karana"] as const;

export function BirthScreen({
  birth,
  onBirth,
}: {
  /** Kept in memory only, and never put into the address. */
  readonly birth: BirthInput | undefined;
  onBirth(birth: BirthInput | undefined): void;
}) {
  const { words, engine } = useUi();
  const [editing, setEditing] = useState(false);
  const { value, failed, retry } = useAnswer(birth && JSON.stringify(birth), () =>
    birth ? engine.chart(birth) : Promise.reject(new Error("no birth details")),
  );
  const form = !birth || editing;

  return (
    <div className={`birth-screen ${!form && value?.kind === "chart" ? "is-sheet" : ""}`}>
      <h1>{words.birth.title}</h1>
      {form ? (
        <>
          <p>{words.birth.intro}</p>
          <BirthForm
            start={birth}
            onShow={(next) => {
              setEditing(false);
              onBirth(next);
            }}
          />
          <Saved
            onOpen={(chart) => {
              setEditing(false);
              onBirth(chart.birth);
            }}
          />
        </>
      ) : (
        <button type="button" className="quiet" onClick={() => setEditing(true)}>
          {words.birth.change}
        </button>
      )}
      {!form && failed && <Retry onRetry={retry} />}
      {!form && !value && !failed && <p role="status">{words.loading}</p>}
      {!form && value?.kind === "timeQuestion" && (
        <TimeChoice question={value} onChoose={(id) => onBirth({ ...birth, timeChoice: id })} />
      )}
      {!form && value?.kind === "chart" && (
        <div className="sheet">
          <Charts view={value} born={<Born birth={birth} view={value} />} />
          <PieceTable view={value} />
          <HouseTable view={value} />
          <MeetingTable view={value} />
          <Dasa key={JSON.stringify(birth)} dasa={value.dasa} />
          {value.highlights.length > 0 && (
            <Panel title={words.birth.highlights}>
              <ul className="highlights">
                {value.highlights.map((highlight) => (
                  <li key={highlight.id}>
                    <strong>{highlight.title}</strong>
                    <span>{highlight.reason}</span>
                    <span className="hint">{words.results.source(highlight.source)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <People title={words.people.title} subject={birth} />
          <BirthDay day={value.day} />
          <Panel title={words.birth.save}>
            <SaveBox birth={birth} />
          </Panel>
          <Panel title={words.birth.holds} className="is-full">
            <ul className="facts">
              {[...value.holds, ...value.facts].map((fact) => (
                <li key={fact.id}>{fact.text}</li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  );
}

/** What stands in the middle of the Rasi chart. */
function Born({ birth, view }: { readonly birth: BirthInput; readonly view: ChartView }) {
  const { words, terms } = useUi();
  const moon = view.charts.D1.find(({ body }) => body === "moon");
  return (
    <>
      <span className="page-title">{shortDate(words, birth.when.date)}</span>
      <span className="page-text">
        {`${view.day.calendarWeekday}, ${words.clock(birth.when.time)}`}
      </span>
      <span className="page-text" lang={birth.place.nameLanguage}>
        {birth.place.name}
      </span>
      {moon && (
        <>
          <span className="page-text">{`${moon.name}: ${terms.signs[moon.sign - 1]?.name}`}</span>
          <span className="page-star">{moon.nakshatra}</span>
        </>
      )}
    </>
  );
}

/** The panchangam of the moment of birth. */
function BirthDay({ day }: { readonly day: DayView }) {
  const { words } = useUi();
  const rows = [
    [words.day.calendarDay, `${day.calendarDate}, ${day.calendarWeekday}`],
    [words.day.tamilDay, [day.tamilDate, day.tamilWeekday].filter(Boolean).join(", ")],
    ...LIMBS.map((limb) => [words.day.limbs[limb], day[limb][0]?.name ?? ""] as const),
    [words.day.sunrise, day.sunrise],
  ] as const;
  return (
    <Panel title={words.day.title}>
      <table className="table is-pairs">
        <tbody>
          {rows
            .filter(([, text]) => text)
            .map(([name, text]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{text}</td>
              </tr>
            ))}
        </tbody>
      </table>
      {day.daysDiffer && (
        <p className="hint">{words.day.stillBefore(day.tamilWeekday, day.calendarWeekday)}</p>
      )}
    </Panel>
  );
}

function SaveBox({ birth }: { readonly birth: BirthInput }) {
  const { words } = useUi();
  const [name, setName] = useState("");
  const [state, setState] = useState<"idle" | "saved" | "full">("idle");
  return (
    <form
      className="save"
      onSubmit={(event) => {
        event.preventDefault();
        const chart = { id: crypto.randomUUID(), name: name.trim(), birth };
        const stored = saveChart(deviceStore(), chart);
        setState(stored.some((one) => one.id === chart.id) ? "saved" : "full");
      }}
    >
      <label className="field">
        <span className="field-label">{words.birth.name}</span>
        <input
          type="text"
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <button type="submit" className="button is-plain" disabled={state === "saved"}>
        {words.birth.save}
      </button>
      <p className="hint" role="status">
        {state === "saved" && words.birth.saved}
        {state === "full" && words.birth.notSaved}
      </p>
    </form>
  );
}

/** Charts kept on this device, each of which can be deleted, or all in one step (PRIV-004). */
function Saved({ onOpen }: { onOpen(chart: SavedChart): void }) {
  const { words } = useUi();
  const [charts, setCharts] = useState(() => savedCharts(deviceStore()));
  const [emptied, setEmptied] = useState(false);
  return (
    <>
      <p role="status">{emptied && words.birth.removedAll}</p>
      {charts.length > 0 && (
        <Panel title={words.birth.savedTitle}>
          <p className="hint">{words.birth.savedHint}</p>
          <ul className="saved">
            {charts.map((chart) => {
              const name = chart.name || words.birth.unnamed;
              return (
                <li key={chart.id}>
                  <button
                    type="button"
                    className="saved-open"
                    aria-label={words.birth.open(name)}
                    onClick={() => onOpen(chart)}
                  >
                    <strong>{name}</strong>
                    <span>{shortDate(words, chart.birth.when.date)}</span>
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    aria-label={words.birth.removeNamed(name)}
                    onClick={() => setCharts(deleteChart(deviceStore(), chart.id))}
                  >
                    {words.birth.remove}
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="button is-plain"
            onClick={() => {
              setCharts(deleteAllCharts(deviceStore()));
              setEmptied(true);
            }}
          >
            {words.birth.removeAll}
          </button>
        </Panel>
      )}
    </>
  );
}

function shortDate(words: Words, iso: string): string {
  const { day, month, year } = partsOf(iso);
  return words.shortDate(day, words.months[month - 1] ?? "", year);
}
