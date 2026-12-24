import type { CompareView, SlotPart, SlotView } from "../../present/contract.ts";
import { useUi } from "../ui.tsx";

/** The rows that every slot has at the same height, so the eye can go across. */
const ROWS = ["tamilDays", "lagnam", "nakshatra", "tithi", "pieces"] as const;
type Row = (typeof ROWS)[number];

/** Columns on a wide screen and cards on a phone, in the order in which the slots were typed. */
export function SideBySide({
  view,
  onOpenDay,
}: {
  readonly view: CompareView;
  onOpenDay(date: string): void;
}) {
  const { words, terms } = useUi();
  const { slots } = view;
  const titles: Readonly<Record<Row, string>> = {
    tamilDays: words.day.tamilDay,
    lagnam: terms.bodies.lagnam.name,
    nakshatra: words.day.limbs.nakshatra,
    tithi: words.day.limbs.tithi,
    pieces: words.compare.pieces,
  };
  // A row that no slot can fill is left out for all of them.
  const rows = ROWS.filter((row) => slots.some((slot) => slot[row].length > 0));
  return (
    <section aria-label={words.compare.result}>
      <h2>{words.compare.result}</h2>
      {view.facts.map((fact) => (
        <p key={fact.id} className="hint">
          {fact.text}
        </p>
      ))}
      <ol className={`columns of-${slots.length}`}>
        {slots.map((slot, index) => (
          // The same time can be typed twice, so only the position tells them apart.
          <li key={index} className="column" style={{ gridRow: `span ${rows.length + 2}` }}>
            <div className="column-head">
              <span className="column-number">{words.compare.slot(index + 1)}</span>
              <h3>{slot.day}</h3>
              <p className="window-time">{words.results.between(slot.start, slot.end)}</p>
              <p className="window-length">{words.results.lasts(slot.length)}</p>
            </div>
            {rows.map((row) => (
              <Parts key={row} title={titles[row]} parts={slot[row]} />
            ))}
            <Notes slot={slot} onOpenDay={onOpenDay} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function Parts({ title, parts }: { readonly title: string; readonly parts: readonly SlotPart[] }) {
  // The empty box keeps the rows of the other columns in line.
  if (parts.length === 0) return <div className="part is-empty" />;
  return (
    <div className="part">
      <h4>{title}</h4>
      <ul>
        {parts.map(({ name, span }) => (
          <li key={`${name} ${span}`}>
            <strong>{name}</strong> <span>{span}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Notes({ slot, onOpenDay }: { readonly slot: SlotView; onOpenDay(date: string): void }) {
  const { words } = useUi();
  return (
    <div className="part">
      {slot.highlights.length > 0 && (
        <>
          <h4>{words.compare.highlights}</h4>
          <ul className="highlights">
            {slot.highlights.map((highlight) => (
              <li key={`${highlight.id} ${highlight.span}`}>
                <strong>{highlight.title}</strong>
                <span>{highlight.span}</span>
                <span>{highlight.reason}</span>
                <span className="hint">{words.results.source(highlight.source)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {slot.facts.map((fact) => (
        <p key={fact.id} className="hint">
          {fact.text}
        </p>
      ))}
      <button type="button" className="quiet" onClick={() => onOpenDay(slot.date)}>
        {words.results.openDay}
      </button>
    </div>
  );
}
