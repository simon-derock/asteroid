import { type FormEvent, useState } from "react";
import type { BirthInput, PlaceChoice, TimeQuestion } from "../../present/contract.ts";
import { DateField, TimeField } from "../parts/controls.tsx";
import { PlaceField } from "../parts/place-field.tsx";
import { useUi } from "../ui.tsx";

export function BirthForm({
  start,
  onShow,
}: {
  readonly start: BirthInput | undefined;
  onShow(birth: BirthInput): void;
}) {
  const { words } = useUi();
  const [date, setDate] = useState(start?.when.date ?? "");
  const [time, setTime] = useState(start?.when.time.slice(0, 5) ?? "");
  const [place, setPlace] = useState<PlaceChoice | undefined>(start?.place);
  const [asked, setAsked] = useState(false);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setAsked(true);
    if (date && time && place) onShow({ place, when: { date, time } });
  };

  return (
    <form className="birth-form" onSubmit={submit} noValidate>
      <DateField label={words.birth.date} value={date} onChange={setDate} />
      <TimeField label={words.birth.time} value={time} onChange={setTime} />
      <PlaceField label={words.birth.place} value={place} onChange={setPlace} />
      {asked && !(date && time && place) && (
        <p className="field-note" role="alert">
          {!date ? words.birth.needDate : !time ? words.birth.needTime : words.birth.needPlace}
        </p>
      )}
      <button type="submit" className="button">
        {words.birth.show}
      </button>
    </form>
  );
}

/** A clock change repeated or skipped this time, so the user says which one it was (TIME-002). */
export function TimeChoice({
  question,
  onChoose,
}: {
  readonly question: TimeQuestion;
  onChoose(id: string): void;
}) {
  const { words } = useUi();
  return (
    <section className="time-choice" aria-label={words.birth.question}>
      <h2>{words.birth.question}</h2>
      <p>{question.text}</p>
      {question.choices.map((choice) => (
        <button
          key={choice.id}
          type="button"
          className="suggestion"
          onClick={() => onChoose(choice.id)}
        >
          {choice.label}
        </button>
      ))}
    </section>
  );
}
