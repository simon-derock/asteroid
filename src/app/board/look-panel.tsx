import { type ReactNode, useId, useState } from "react";
import type { PlaceChoice } from "../../present/contract.ts";
import { Choice, DateField, TimeField } from "../parts/controls.tsx";
import { PlaceField } from "../parts/place-field.tsx";
import { partsOf } from "../state/dates.ts";
import { type Look, type SpanName, spanFrom } from "../state/look.ts";
import { ADDRESS } from "../state/route.ts";
import { useUi } from "../ui.tsx";
import type { PurposeName } from "../words/index.ts";

type Topic = "place" | "dates" | "hours" | "purpose";

/** Place, dates, hours and purpose as four plain facts. Tapping one opens it for a change. */
export function LookPanel({
  look,
  today,
  onChange,
}: {
  readonly look: Look;
  readonly today: string;
  onChange(look: Look): void;
}) {
  const { words, terms } = useUi();
  const [open, setOpen] = useState<Topic>();
  const id = useId();
  const short = (iso: string): string => {
    const { day, month, year } = partsOf(iso);
    return words.shortDate(day, words.months[month - 1] ?? "", year);
  };
  const { purpose } = look;
  const facts: readonly { topic: Topic; label: string; value: string; lang?: string }[] = [
    {
      topic: "place",
      label: words.field.place,
      value: look.place.name,
      ...(look.place.nameLanguage ? { lang: look.place.nameLanguage } : {}),
    },
    {
      topic: "dates",
      label: words.search.dates,
      value:
        look.span === "own"
          ? `${short(look.from)} – ${short(look.to)}`
          : words.search.span[look.span],
    },
    {
      topic: "hours",
      label: words.search.hours,
      value: look.hours
        ? words.search.hoursText(words.clock(look.hours.from), words.clock(look.hours.to))
        : words.search.anyHour,
    },
    {
      topic: "purpose",
      label: words.search.purpose,
      value:
        purpose.kind === "opening"
          ? [words.search.purposes.opening, terms.nakshatras[(purpose.nakshatra ?? 0) - 1]]
              .filter(Boolean)
              .join(", ")
          : words.search.purposes.any,
    },
  ];
  const panels: Readonly<Record<Topic, ReactNode>> = {
    place: <PlaceTopic look={look} onChange={onChange} onDone={() => setOpen(undefined)} />,
    dates: <DatesTopic look={look} today={today} onChange={onChange} />,
    hours: <HoursTopic look={look} onChange={onChange} />,
    purpose: (
      <>
        <PurposeTopic look={look} onChange={onChange} hideLabel />
        <a className="quiet" href={ADDRESS.compare} onClick={() => scrollTo(0, 0)}>
          {words.compare.link}
        </a>
      </>
    ),
  };

  return (
    <section className="look" aria-label={words.search.label}>
      <div className="look-facts">
        {facts.map(({ topic, label, value, lang }) => (
          <button
            key={topic}
            type="button"
            className="look-fact"
            aria-expanded={open === topic}
            aria-controls={`${id}-panel`}
            onClick={() => setOpen(open === topic ? undefined : topic)}
          >
            <span className="look-label">{label}</span>
            <span className="look-value" lang={lang}>
              {value}
            </span>
          </button>
        ))}
      </div>
      <div id={`${id}-panel`}>
        {open && (
          <div className="look-panel" key={open}>
            {panels[open]}
            <button type="button" className="quiet" onClick={() => setOpen(undefined)}>
              {words.search.done}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

interface TopicProps {
  readonly look: Look;
  onChange(look: Look): void;
}

function PlaceTopic({ look, onChange, onDone }: TopicProps & { onDone(): void }) {
  const { words } = useUi();
  // While someone types, the search keeps the last complete place.
  const [draft, setDraft] = useState<PlaceChoice | undefined>(look.place);
  return (
    <PlaceField
      label={words.field.place}
      value={draft}
      onChange={(place) => {
        setDraft(place);
        if (!place) return;
        onChange({ ...look, place });
        onDone();
      }}
    />
  );
}

function DatesTopic({ look, today, onChange }: TopicProps & { readonly today: string }) {
  const { words } = useUi();
  const [from, setFrom] = useState(look.from);
  const [to, setTo] = useState(look.to);
  const own = look.span === "own";
  const wrong = from !== "" && to !== "" && to < from;

  const change = (nextFrom: string, nextTo: string): void => {
    setFrom(nextFrom);
    setTo(nextTo);
    if (nextFrom && nextTo && nextFrom <= nextTo) {
      onChange({ ...look, span: "own", from: nextFrom, to: nextTo });
    }
  };

  return (
    <>
      <Choice<SpanName>
        label={words.search.dates}
        hideLabel
        value={look.span}
        options={[
          { id: "quarter", label: words.search.span.quarter },
          { id: "year", label: words.search.span.year },
          { id: "decade", label: words.search.span.decade },
          { id: "own", label: words.search.ownDates },
        ]}
        onChange={(span) => {
          const next = { ...look, ...(span === "own" ? { span } : spanFrom(today, span)) };
          setFrom(next.from);
          setTo(next.to);
          onChange(next);
        }}
      />
      {own && (
        <div className="pair">
          <DateField label={words.search.from} value={from} onChange={(iso) => change(iso, to)} />
          <DateField label={words.search.to} value={to} onChange={(iso) => change(from, iso)} />
          {wrong && (
            <p className="field-note" role="alert">
              {words.search.order}
            </p>
          )}
        </div>
      )}
    </>
  );
}

const SHOP_HOURS = { from: "09:00", to: "18:00" };

function HoursTopic({ look, onChange }: TopicProps) {
  const { words } = useUi();
  const { hours, ...rest } = look;
  return (
    <>
      <Choice
        label={words.search.hours}
        hideLabel
        value={hours ? "only" : "any"}
        options={[
          { id: "any", label: words.search.anyHour },
          { id: "only", label: words.search.onlyHours },
        ]}
        onChange={(kind) => onChange(kind === "any" ? rest : { ...look, hours: SHOP_HOURS })}
      />
      {hours && (
        <div className="pair">
          <TimeField
            label={words.search.hoursFrom}
            value={hours.from}
            onChange={(from) => from && onChange({ ...look, hours: { ...hours, from } })}
          />
          <TimeField
            label={words.search.hoursTo}
            value={hours.to}
            onChange={(to) => to && onChange({ ...look, hours: { ...hours, to } })}
          />
        </div>
      )}
    </>
  );
}

export function PurposeTopic({
  look,
  onChange,
  hideLabel = false,
}: TopicProps & { readonly hideLabel?: boolean }) {
  const { words, terms } = useUi();
  const id = useId();
  const { purpose } = look;
  return (
    <>
      <Choice<PurposeName>
        label={words.search.purpose}
        hideLabel={hideLabel}
        value={purpose.kind}
        options={[
          { id: "any", label: words.search.purposes.any },
          { id: "opening", label: words.search.purposes.opening },
        ]}
        onChange={(kind) =>
          onChange({
            ...look,
            purpose: { kind },
          })
        }
      />
      {purpose.kind === "opening" && (
        <div className="field">
          <label className="field-label" htmlFor={id}>
            {words.search.ownerStar}
          </label>
          <select
            id={id}
            value={purpose.nakshatra ?? ""}
            onChange={(e) =>
              onChange({
                ...look,
                purpose: { kind: "opening", nakshatra: Number(e.target.value) },
              })
            }
          >
            <option value="" disabled>
              {words.ask.chooseStar}
            </option>
            {terms.nakshatras.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  );
}
