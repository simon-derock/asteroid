import { useState } from "react";
import type { BirthInput, Board } from "../../present/contract.ts";
import { useAnswer, useUi } from "../ui.tsx";
import { Panel } from "./controls.tsx";

/** One well-known person and one thing in common. A tap shows the next (FAME-001). */
export function People({
  title,
  subject,
}: {
  readonly title: string;
  readonly subject: BirthInput | Board;
}) {
  const { words, engine } = useUi();
  const key = JSON.stringify(subject);
  const { value: people } = useAnswer(key, () => engine.sharedWith(subject));
  const [at, setAt] = useState({ key, index: 0 });
  const index = at.key === key ? at.index : 0;
  const person = people?.[index % (people.length || 1)];
  // Nobody in the collection, or no answer: the page is complete without this extra.
  if (!people || !person) return null;
  return (
    <Panel title={title} className="people">
      <div aria-live="polite">
        <p className="person">
          <strong>{person.person}</strong>
          <span>{person.known}</span>
          <span>{words.people.born(person.born)}</span>
        </p>
        <p className="shared">{person.shared}</p>
        <p className="hint">{person.rarity}</p>
        <p className="hint">{words.results.source(person.source)}</p>
      </div>
      {people.length > 1 && (
        <button
          type="button"
          className="quiet"
          onClick={() => setAt({ key, index: (index + 1) % people.length })}
        >
          {words.people.next}
        </button>
      )}
    </Panel>
  );
}
