import { type FormEvent, useId, useState } from "react";
import type { AskView, Board } from "../../present/contract.ts";
import { Retry } from "../parts/controls.tsx";
import { useUi } from "../ui.tsx";

/**
 * Turns a question into a board (ASK-001). The board is filled at once so that it can be checked
 * and changed, and nothing is searched until the user says so.
 */
export function AskBox({
  current,
  onFill,
  waiting,
  onUndo,
}: {
  readonly current: Board;
  onFill(boards: readonly Board[]): void;
  /** The board is filled and not yet confirmed. The button for that stands below the board. */
  readonly waiting: boolean;
  onUndo(): void;
}) {
  const { words, engine } = useUi();
  const id = useId();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "asking" | "failed">("idle");
  const [answer, setAnswer] = useState<AskView>();
  const used = (answer?.understood.length ?? 0) > 0;
  const checking = waiting && used;

  const ask = async (): Promise<void> => {
    if (!text.trim()) return;
    setState("asking");
    try {
      const view = await engine.ask(text, current);
      setAnswer(view);
      setState("idle");
      if (view.understood.length > 0) onFill(view.boards);
    } catch {
      setState("failed");
    }
  };

  return (
    <section className="ask" aria-label={words.ask.label}>
      {checking ? (
        <>
          <h2 className="field-label">{words.ask.label}</h2>
          <p>{text}</p>
        </>
      ) : (
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void ask();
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
      {state === "failed" && <Retry onRetry={() => void ask()} />}
      <div role="status">
        {answer && (checking || !used) && (
          <div className="answer">
            {answer.understood.length > 0 && (
              <Words label={words.ask.understood} list={answer.understood} />
            )}
            {answer.notUnderstood.length > 0 && (
              <Words label={words.ask.notUnderstood} list={answer.notUnderstood} faint />
            )}
            <p>{used ? words.ask.check : words.ask.nothing}</p>
          </div>
        )}
      </div>
      {checking && (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            setAnswer(undefined);
            onUndo();
          }}
        >
          {words.ask.undo}
        </button>
      )}
    </section>
  );
}

function Words({
  label,
  list,
  faint = false,
}: {
  readonly label: string;
  readonly list: readonly string[];
  readonly faint?: boolean;
}) {
  return (
    <p className="answer-words">
      <span className="hint">{label}</span>
      {list.map((word) => (
        <span key={word} className={faint ? "word is-faint" : "word"}>
          {word}
        </span>
      ))}
    </p>
  );
}
