import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import type { Slot } from "../../present/contract.ts";
import { PurposeTopic } from "../board/look-panel.tsx";
import { DateField, Retry, TimeField } from "../parts/controls.tsx";
import { PlaceField } from "../parts/place-field.tsx";
import { arrangementOf, type Game } from "../state/game.ts";
import { boardOf } from "../state/look.ts";
import { ADDRESS } from "../state/route.ts";
import {
  addDraft,
  type Comparing,
  changeDraft,
  type Draft,
  endsNextDay,
  FEWEST_SLOTS,
  MOST_SLOTS,
  problemOf,
  removeDraft,
  slotsOf,
} from "../state/slots.ts";
import { useAnswer, useUi } from "../ui.tsx";
import { SideBySide } from "./side-by-side.tsx";

/** Two to five times that someone was given, such as by a hall, and what each one has (MUH-003). */
export function CompareScreen({
  game,
  comparing,
  onGame,
  onComparing,
  onOpenDay,
}: {
  readonly game: Game;
  readonly comparing: Comparing;
  onGame(game: Game): void;
  onComparing(next: Comparing): void;
  onOpenDay(date: string): void;
}) {
  const { words, engine } = useUi();
  const { look } = game;
  const { drafts, asked } = comparing;
  const [place, setPlace] = useState<typeof look.place | undefined>(look.place);
  const [tried, setTried] = useState(false);
  const results = useRef<HTMLDivElement>(null);
  const toResults = useRef(false);

  const board = boardOf(arrangementOf(game), look);
  const { purpose } = look;
  const star = purpose.kind === "opening" ? purpose.nakshatra : undefined;
  const owner =
    purpose.kind === "opening" ? { ...(star === undefined ? {} : { nakshatra: star }) } : undefined;
  const { value, failed, retry } = useAnswer(
    asked.length > 0 ? JSON.stringify([asked, board.placements, board.place, owner]) : undefined,
    () => engine.compare(asked, board, owner),
  );

  // Only after the button: a change of the purpose must not take the reader away from it.
  useEffect(() => {
    if (!value || !toResults.current) return;
    toResults.current = false;
    results.current?.scrollIntoView({ block: "start" });
    results.current?.focus({ preventScroll: true });
  }, [value]);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setTried(true);
    const slots = slotsOf(drafts);
    if (!slots) return;
    toResults.current = true;
    onComparing({ ...comparing, asked: slots });
    // The same times as before bring no new answer to wait for.
    if (value && JSON.stringify(slots) === JSON.stringify(asked)) {
      toResults.current = false;
      results.current?.focus();
    }
  };
  const change = (next: readonly Draft[]): void => onComparing({ ...comparing, drafts: next });

  return (
    <div className="compare-screen">
      <a className="back" href={ADDRESS.board} onClick={() => scrollTo(0, 0)}>
        {words.compare.back}
      </a>
      <h1>{words.compare.title}</h1>
      <p className="compare-intro">{words.compare.intro}</p>
      <form onSubmit={submit} noValidate>
        <div className="pair">
          <PlaceField
            label={words.field.place}
            value={place}
            onChange={(next) => {
              setPlace(next);
              if (next) onGame({ ...game, look: { ...look, place: next } });
            }}
          />
          <div className="compare-purpose">
            <PurposeTopic look={look} onChange={(next) => onGame({ ...game, look: next })} />
          </div>
        </div>
        <ol className="slots">
          {drafts.map((draft, index) => (
            <SlotRow
              key={draft.id}
              draft={draft}
              number={index + 1}
              tried={tried}
              onChange={(part) => change(changeDraft(drafts, draft.id, part))}
              onRemove={
                drafts.length > FEWEST_SLOTS
                  ? () => change(removeDraft(drafts, draft.id))
                  : undefined
              }
            />
          ))}
        </ol>
        <div className="compare-actions">
          {drafts.length < MOST_SLOTS && (
            <button
              type="button"
              className="button is-plain"
              onClick={() => {
                setTried(false);
                change(addDraft(drafts));
              }}
            >
              {words.compare.add}
            </button>
          )}
          <button type="submit" className="button">
            {words.compare.show}
          </button>
        </div>
      </form>
      {failed && <Retry onRetry={retry} />}
      <div ref={results} className="compared" tabIndex={-1}>
        {asked.length > 0 && !value && !failed && <p role="status">{words.loading}</p>}
        {value && <SideBySide view={value} onOpenDay={onOpenDay} />}
      </div>
    </div>
  );
}

function SlotRow({
  draft,
  number,
  tried,
  onChange,
  onRemove,
}: {
  readonly draft: Draft;
  readonly number: number;
  /** Someone has asked for the comparison, so a gap is worth a word. */
  readonly tried: boolean;
  onChange(part: Partial<Slot>): void;
  readonly onRemove: (() => void) | undefined;
}) {
  const { words } = useUi();
  const id = useId();
  const problem = tried ? problemOf(draft) : undefined;
  return (
    <li className="slot" aria-labelledby={id}>
      <div className="slot-head">
        <h2 id={id}>{words.compare.slot(number)}</h2>
        {onRemove && (
          <button
            type="button"
            className="quiet"
            aria-label={words.compare.removeSlot(number)}
            onClick={onRemove}
          >
            {words.compare.remove}
          </button>
        )}
      </div>
      <div className="slot-fields">
        <DateField
          label={words.compare.date}
          value={draft.date}
          onChange={(date) => onChange({ date })}
        />
        <TimeField
          label={words.search.hoursFrom}
          value={draft.from}
          onChange={(from) => onChange({ from })}
        />
        <TimeField
          label={words.search.hoursTo}
          value={draft.to}
          onChange={(to) => onChange({ to })}
        />
      </div>
      {endsNextDay(draft) && <p className="hint">{words.compare.nextDay}</p>}
      {problem && (
        <p className="field-note" role="alert">
          {problem === "incomplete" ? words.compare.needAll : words.compare.needLength}
        </p>
      )}
    </li>
  );
}
