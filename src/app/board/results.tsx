import { type Ref, useState } from "react";
import type { Board, WindowView } from "../../present/contract.ts";
import { Panel, Retry } from "../parts/controls.tsx";
import { useUi } from "../ui.tsx";
import type { Found } from "./use-search.ts";

const PAGE = 12;

/** One line under the board: how many times fit, and a way to leaf through them. */
export function ResultBar({
  found,
  index,
  onIndex,
  onSeeAll,
}: {
  readonly found: Found;
  readonly index: number;
  onIndex(index: number): void;
  onSeeAll(): void;
}) {
  const { words } = useUi();
  const count = found.windows.length;
  if (count === 0) {
    return (
      <div className="bar">
        <span>{found.state === "searching" ? words.results.searching : ""}</span>
      </div>
    );
  }
  return (
    <div className="bar">
      <button
        type="button"
        className="step"
        aria-label={words.results.previous}
        disabled={index === 0}
        onClick={() => onIndex(index - 1)}
      >
        <Arrow back />
      </button>
      <span className="bar-count">{words.results.position(index + 1, count)}</span>
      <button
        type="button"
        className="step"
        aria-label={words.results.next}
        disabled={index >= count - 1}
        onClick={() => onIndex(index + 1)}
      >
        <Arrow />
      </button>
      <button type="button" className="quiet" onClick={onSeeAll}>
        {words.results.seeAll}
      </button>
    </div>
  );
}

/** Every window with its day, start, end, length and reasons, in the order they were found. */
export function Results({
  found,
  ready,
  index,
  panelRef,
  onIndex,
  onOpenDay,
  onBoard,
  onWiden,
}: {
  readonly found: Found & { again(): void };
  /** A question has filled the board, and the search waits for the user. */
  readonly ready: boolean;
  readonly index: number;
  readonly panelRef: Ref<HTMLDivElement>;
  onIndex(index: number): void;
  onOpenDay(window: WindowView): void;
  onBoard(board: Board): void;
  /** Missing when the search already covers the longest span. */
  readonly onWiden: (() => void) | undefined;
}) {
  const { words } = useUi();
  const [pages, setPages] = useState(1);
  const { windows, state, suggestions } = found;
  const shown = windows.slice(0, pages * PAGE);
  const canChange =
    state === "finished" &&
    windows.length === 0 &&
    (suggestions.length > 0 || found.facts.length === 0);

  return (
    <div ref={panelRef} className="results" tabIndex={-1}>
      <Panel title={words.results.title}>
        {state === "searching" && (
          <progress
            className="progress"
            value={found.done || undefined}
            aria-label={words.results.searching}
          />
        )}
        <p className="results-count" role="status">
          {state === "idle" && (ready ? words.results.ready : words.results.waiting)}
          {state === "searching" && windows.length === 0 && words.results.searching}
          {windows.length > 0 && words.results.count(windows.length)}
        </p>
        {state === "failed" && <Retry onRetry={found.again} />}
        {state === "finished" &&
          found.facts.map((fact) => (
            <p key={fact.id} className="hint">
              {fact.text}
            </p>
          ))}
        {/* When a fact says why nothing is found, other dates would not change it. */}
        {canChange && (
          <div className="suggestions">
            <h3>{words.results.suggestions}</h3>
            <p className="hint">{words.results.suggestionsHint}</p>
            {suggestions.map((change) => (
              <button
                key={change.id}
                type="button"
                className="suggestion"
                onClick={() => onBoard(change.board)}
              >
                {change.text}
              </button>
            ))}
            {onWiden && (
              <button type="button" className="suggestion" onClick={onWiden}>
                {words.results.widen}
              </button>
            )}
          </div>
        )}
        <ol className="windows">
          {shown.map((window, at) => (
            <li key={window.id} className={at === index ? "window is-shown" : "window"}>
              <h3>{window.day}</h3>
              <p className="window-time">{words.results.between(window.start, window.end)}</p>
              <p className="window-length">{words.results.lasts(window.length)}</p>
              {window.highlights.length > 0 && (
                <details className="why">
                  <summary>{words.results.why}</summary>
                  <ul>
                    {window.highlights.map((highlight) => (
                      <li key={highlight.id}>
                        <strong>{highlight.title}</strong>
                        <span>{highlight.reason}</span>
                        <span className="hint">{words.results.source(highlight.source)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {window.facts.map((fact) => (
                <p key={fact.id} className="hint">
                  {fact.text}
                </p>
              ))}
              <div className="window-actions">
                {at === index ? (
                  <span className="shown-note">{words.results.shownOnBoard}</span>
                ) : (
                  <button type="button" className="quiet" onClick={() => onIndex(at)}>
                    {words.results.showOnBoard}
                  </button>
                )}
                <button type="button" className="quiet" onClick={() => onOpenDay(window)}>
                  {words.results.openDay}
                </button>
              </div>
            </li>
          ))}
        </ol>
        {windows.length > shown.length && (
          <button type="button" className="button" onClick={() => setPages(pages + 1)}>
            {words.results.more}
          </button>
        )}
      </Panel>
    </div>
  );
}

export function Arrow({ back = false }: { readonly back?: boolean }) {
  return (
    <svg className="arrow" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d={back ? "M10.5 3 5.5 8l5 5" : "m5.5 3 5 5-5 5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
