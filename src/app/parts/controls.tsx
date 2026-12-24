import { type ReactNode, useId, useState } from "react";
import { isoDate, partsOf } from "../state/dates.ts";
import { useUi } from "../ui.tsx";

/** A small set of choices of which one is always on. */
export function Choice<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly hideLabel?: boolean;
  readonly options: readonly { readonly id: T; readonly label: string }[];
  readonly value: T | undefined;
  onChange(value: T): void;
}) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend className={hideLabel ? "unseen" : "choice-label"}>{label}</legend>
      <div className="choice-row">
        {options.map((option) => (
          <label key={option.id} className="choice-option">
            <input
              type="radio"
              name={name}
              checked={option.id === value}
              onChange={() => onChange(option.id)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Day, month and year apart. A native date input would show the browser's own language, and
 * scrolling a calendar back to a birth year is slow.
 */
export function DateField({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  /** `YYYY-MM-DD`, or empty. */
  readonly value: string;
  /** Called with an empty text while the three parts are not a real day. */
  onChange(iso: string): void;
}) {
  const { words } = useUi();
  const id = useId();
  const [draft, setDraft] = useState(() => split(value));
  const [last, setLast] = useState(value);
  // The value was changed from outside, such as by a preset.
  if (value !== last) {
    setLast(value);
    if (value) setDraft(split(value));
  }
  const complete = draft.day !== "" && draft.month !== "" && draft.year.length === 4;
  const invalid = complete && value === "";

  const change = (next: typeof draft): void => {
    setDraft(next);
    const iso =
      next.year.length === 4
        ? (isoDate(Number(next.year), Number(next.month), Number(next.day)) ?? "")
        : "";
    setLast(iso);
    onChange(iso);
  };

  return (
    <fieldset className="field" aria-describedby={invalid ? `${id}-note` : undefined}>
      <legend className="field-label">{label}</legend>
      <div className="field-row">
        <label className="mini mini-day">
          <span>{words.field.day}</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            value={draft.day}
            aria-invalid={invalid}
            onChange={(e) => change({ ...draft, day: digits(e.target.value) })}
          />
        </label>
        <label className="mini mini-month">
          <span>{words.field.month}</span>
          <select
            value={draft.month}
            aria-invalid={invalid}
            onChange={(e) => change({ ...draft, month: e.target.value })}
          >
            <option value="" disabled hidden />
            {words.months.map((name, index) => (
              <option key={name} value={String(index + 1)}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="mini mini-year">
          <span>{words.field.year}</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={draft.year}
            aria-invalid={invalid}
            onChange={(e) => change({ ...draft, year: digits(e.target.value) })}
          />
        </label>
      </div>
      {invalid && (
        <p className="field-note" id={`${id}-note`} role="alert">
          {words.field.checkDate}
        </p>
      )}
    </fieldset>
  );
}

/** Hour and minute. Each hour is written both ways, so 6 in the evening is never 6 in the morning. */
export function TimeField({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  /** `HH:MM`, or empty. */
  readonly value: string;
  onChange(time: string): void;
}) {
  const { words } = useUi();
  const [hour, setHour] = useState(value.slice(0, 2));
  const [minute, setMinute] = useState(value.slice(3, 5));
  const invalid = minute !== "" && Number(minute) > 59;

  const change = (nextHour: string, nextMinute: string): void => {
    setHour(nextHour);
    setMinute(nextMinute);
    const ready = nextHour !== "" && nextMinute !== "" && Number(nextMinute) <= 59;
    onChange(ready ? `${nextHour}:${nextMinute.padStart(2, "0")}` : "");
  };

  return (
    <fieldset className="field">
      <legend className="field-label">{label}</legend>
      <div className="field-row">
        <label className="mini mini-hour">
          <span>{words.field.hour}</span>
          <select value={hour} onChange={(e) => change(e.target.value, minute || "00")}>
            <option value="" disabled hidden />
            {Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")).map((h) => (
              <option key={h} value={h}>
                {`${h} (${words.hour(Number(h))})`}
              </option>
            ))}
          </select>
        </label>
        <label className="mini mini-minute">
          <span>{words.field.minute}</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            value={minute}
            aria-invalid={invalid}
            onChange={(e) => change(hour, digits(e.target.value))}
          />
        </label>
      </div>
      {invalid && (
        <p className="field-note" role="alert">
          {words.field.checkMinute}
        </p>
      )}
    </fieldset>
  );
}

/** A line for something that did not load, with the way out next to it. */
export function Retry({ onRetry }: { onRetry(): void }) {
  const { words } = useUi();
  return (
    <p className="note" role="alert">
      {words.notLoaded}{" "}
      <button type="button" className="quiet" onClick={onRetry}>
        {words.tryAgain}
      </button>
    </p>
  );
}

export function Panel({
  title,
  children,
  className = "",
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  const id = useId();
  return (
    <section className={`panel ${className}`} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

function split(iso: string): { day: string; month: string; year: string } {
  if (!iso) return { day: "", month: "", year: "" };
  const { day, month, year } = partsOf(iso);
  return { day: String(day), month: String(month), year: String(year) };
}

function digits(text: string): string {
  return text.replace(/\D/g, "");
}
