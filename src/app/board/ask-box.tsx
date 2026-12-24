import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import type {
  AskAnswers,
  AskBoards,
  AskOpen,
  AskQuestion,
  AskView,
  Board,
} from "../../present/contract.ts";
import { Retry } from "../parts/controls.tsx";
import { useUi } from "../ui.tsx";

interface Asked {
  readonly text: string;
  readonly current: Board;
  readonly answers: AskAnswers;
}

/**
 * Turns a question into a board (ASK-001). The board is filled at once so that it can be checked
 * and changed, and nothing is searched until the user says so.
 */
export function AskBox({
  current,
  onFill,
  waiting,
  onUndo,
  onStar,
}: {
  /** The board before the question. */
  readonly current: Board;
  onFill(asked: AskBoards): void;
  /** The board is filled and not yet confirmed. The button for that stands below the board. */
  readonly waiting: boolean;
  onUndo(): void;
  /** Given while an opening still needs the owner's nakshatra. */
  readonly onStar: ((nakshatra: number) => void) | undefined;
}) {
  const { language, words, engine } = useUi();
  const id = useId();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "asking" | "failed">("idle");
  const [asked, setAsked] = useState<Asked>();
  const [view, setView] = useState<AskView>();
  const written = useRef(language);
  const answer = useRef<HTMLDivElement>(null);
  const checking = waiting && view?.kind === "boards";

  const ask = async (next: Asked): Promise<void> => {
    setAsked(next);
    setState("asking");
    try {
      const found = await engine.ask(next.text, next.current, next.answers);
      written.current = language;
      setView(found);
      setState("idle");
      if (found.kind === "boards") onFill(found);
    } catch {
      setState("failed");
    }
  };

  // The answer is written in the language of the app, so it is written again when that changes.
  useEffect(() => {
    if (!asked || !view || written.current === language) return;
    written.current = language;
    let latest = true;
    engine.ask(asked.text, asked.current, asked.answers).then(
      (found) => latest && setView(found),
      () => latest && setState("failed"),
    );
    return () => {
      latest = false;
    };
  }, [language, asked, view, engine]);

  // On a phone an answer without a board can end up below the fold.
  useEffect(() => {
    if (view && view.kind !== "boards") answer.current?.scrollIntoView({ block: "nearest" });
  }, [view]);

  const choose = (question: AskQuestion, option: number): void => {
    if (!asked) return;
    void ask({ ...asked, answers: { ...asked.answers, [question.id]: option } });
    // The pressed button goes away with its question.
    answer.current?.focus();
  };

  return (
    <section className="ask" aria-label={words.ask.label}>
      {checking ? (
        <>
          <h2 className="field-label">{words.ask.label}</h2>
          <p>{asked?.text}</p>
        </>
      ) : (
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            if (text.trim()) void ask({ text, current, answers: {} });
          }}
        >
          <label className="field-label" htmlFor={id}>
            {words.ask.label}
          </label>
          <div className="ask-row">
            <input
              id={id}
              type="text"
              autoComplete="off"
              placeholder={words.ask.example}
              aria-describedby={`${id}-hint`}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <button type="submit" className="button" disabled={state === "asking"}>
              {words.ask.go}
            </button>
          </div>
          <p className="field-hint" id={`${id}-hint`}>
            {words.ask.hint}
          </p>
        </form>
      )}
      {state === "failed" && <Retry onRetry={() => asked && void ask(asked)} />}
      <div className="ask-answer" role="status" ref={answer} tabIndex={-1}>
        {view && (checking || view.kind !== "boards") && (
          <div className={view.kind === "reachOut" ? "answer reach-out" : "answer"}>
            {view.kind === "boards" ? (
              <Words label={words.ask.understood} list={view.understood} />
            ) : (
              <p>{view.text}</p>
            )}
            {view.kind !== "boards" && view.call && (
              <a className="button" href={`tel:${view.call.number}`}>
                {view.call.text}
              </a>
            )}
            <Open view={view} onChoose={choose} />
            {view.kind === "boards" && view.kept && <p className="hint">{view.kept}</p>}
            {checking && !onStar && <p>{words.ask.check}</p>}
          </div>
        )}
      </div>
      {checking && onStar && <OwnerStar onStar={onStar} />}
      {checking && (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            setView(undefined);
            onUndo();
          }}
        >
          {words.ask.undo}
        </button>
      )}
    </section>
  );
}

/** Choices to make, and the words that are not on the board (ASK-004). */
function Open({
  view,
  onChoose,
}: {
  readonly view: AskOpen;
  onChoose(question: AskQuestion, option: number): void;
}) {
  const { words } = useUi();
  return (
    <>
      {view.questions.map((question) => (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
        <div key={question.id} className="ask-choice" role="group" aria-label={question.text}>
          <p>
            <q>{question.words}</q> {question.text}
          </p>
          {question.options.map((option, index) => (
            <button
              key={option}
              type="button"
              className="ask-option"
              onClick={() => onChoose(question, index)}
            >
              {option}
            </button>
          ))}
        </div>
      ))}
      {view.notUnderstood.length > 0 && (
        <div className="left-out">
          <p className="hint">{words.ask.notUnderstood}</p>
          <ul>
            {view.notUnderstood.map((one) => (
              <li key={one.why}>
                {one.words.map((word) => (
                  <span key={word} className="word is-faint">
                    {word}
                  </span>
                ))}
                <span className="left-out-why">{one.why}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function OwnerStar({ onStar }: { onStar(nakshatra: number): void }) {
  const { words, terms } = useUi();
  const id = useId();
  return (
    <div className="field owner-star">
      <label className="field-label" htmlFor={id}>
        {words.search.ownerStar}
      </label>
      <select id={id} value="" onChange={(event) => onStar(Number(event.target.value))}>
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
  );
}

function Words({ label, list }: { readonly label: string; readonly list: readonly string[] }) {
  if (list.length === 0) return null;
  return (
    <p className="answer-words">
      <span className="hint">{label}</span>
      {list.map((word) => (
        <span key={word} className="word">
          {word}
        </span>
      ))}
    </p>
  );
}
