import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { BoardChart, SignNumber, WindowView } from "../../present/contract.ts";
import { STILL, useMedia, WIDE } from "../parts/media.ts";
import { People } from "../parts/people.tsx";
import {
  type Arrangement,
  BOARD_CHARTS,
  free,
  type Held,
  lift,
  type Piece,
  placementOf,
  put,
  standingIn,
  targetSign,
  wish,
} from "../state/arrangement.ts";
import {
  arrangementOf,
  type Game,
  lacksStar,
  searchOf,
  withArrangement,
  withBoards,
  withQuestion,
} from "../state/game.ts";
import { boardOf, spanFrom } from "../state/look.ts";
import { useUi } from "../ui.tsx";
import { AskBox } from "./ask-box.tsx";
import { DatePage, OpenCourtyard } from "./courtyard.tsx";
import { fly, makeRoom } from "./fly.ts";
import { Guide, heldIn, type Step } from "./guide.tsx";
import { LookPanel } from "./look-panel.tsx";
import { Arrow, ResultBar, Results } from "./results.tsx";
import { Ring, type SquareFace } from "./ring.tsx";
import { Share } from "./share.tsx";
import { Token } from "./token.tsx";
import { lockedSign, Tray } from "./tray.tsx";
import { type Square, useDrag } from "./use-drag.ts";
import { useSearch, useSquares } from "./use-search.ts";

export function BoardScreen({
  game,
  today,
  linkBroken,
  onGame,
  onOpenDay,
}: {
  readonly game: Game;
  readonly today: string;
  readonly linkBroken: boolean;
  onGame(game: Game): void;
  onOpenDay(window: WindowView): void;
}) {
  const { words, terms } = useUi();
  const wide = useMedia(WIDE);
  const { look } = game;
  const arrangement = arrangementOf(game);
  const board = boardOf(arrangement, look);
  const squares = useSquares(board);
  const search = searchOf(game);
  const found = useSearch(search, look.purpose);

  const [step, setStep] = useState<Step>({ kind: "start" });
  const [visible, setVisible] = useState<BoardChart>("D1");
  const [spoken, setSpoken] = useState("");
  const searchKey = JSON.stringify(search);
  const [picked, setPicked] = useState({ searchKey, index: 0 });
  const index = picked.searchKey === searchKey ? picked.index : 0;
  const window = found.windows[index];
  const [beforeAsk, setBeforeAsk] = useState<Game>();
  const starMissing = lacksStar(game);
  const idle = starMissing
    ? words.results.starFirst
    : game.waiting
      ? words.results.ready
      : words.results.waiting;
  // A question is about the board as it was before, also when it is answered step by step.
  const asking = game.waiting && beforeAsk ? beforeAsk : game;

  const slides = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const flight = useRef<{ from: DOMRect; square: Square; body: string } | undefined>(undefined);
  const spots = useRef<ReturnType<typeof makeRoom>>(new Map());
  const held = heldIn(step);

  const nameOf = (h: Held): string => terms.bodies[h.end ?? h.piece].name;
  const signName = (sign: SignNumber): string => terms.signs[sign - 1]?.name ?? "";

  // The piece is drawn in its square first, and then travels there from where it was.
  useLayoutEffect(() => {
    if (slides.current) spots.current = makeRoom(slides.current, spots.current);
    const { current } = flight;
    flight.current = undefined;
    if (!current) return;
    const { chart, sign } = current.square;
    const target = document.querySelector<HTMLElement>(
      `[data-square="${chart}-${sign}"] [data-token="${current.body}"]`,
    );
    if (target) fly(current.from, target);
  });

  const change = (next: Arrangement): void => onGame(withArrangement(game, next));

  const show = (chart: BoardChart): void => {
    setVisible(chart);
    const row = slides.current;
    row?.scrollTo({
      left: BOARD_CHARTS.indexOf(chart) * row.clientWidth,
      behavior: matchMedia(STILL).matches ? "instant" : "smooth",
    });
  };

  const pickUp = (next: Held): void => {
    setStep({ kind: "held", held: next });
    const only = lockedSign(squares, next.piece);
    const chart = next.from ?? visible;
    const open = squares[next.piece]?.squares[chart].filter((s) => s.matches > 0).length ?? 0;
    setSpoken(
      only
        ? words.board.heldLocked(nameOf(next), signName(only))
        : `${words.board.pickedUp(nameOf(next), open)} ${words.board.keys}`,
    );
  };

  const putBack = (): void => {
    if (held) focusOn(`[data-piece="${held.piece}"]`);
    setStep({ kind: "start" });
    setSpoken("");
  };

  const setDown = (piece: Held, { chart, sign }: Square, from?: DOMRect): void => {
    const target = targetSign(piece, sign);
    const old = placementOf(arrangement, piece.piece, chart);
    const view = squares[piece.piece]?.squares[chart].find((s) => s.sign === target);
    const body = piece.end ?? piece.piece;
    if (old?.sign !== target) {
      // Not counted yet: the piece stays in the hand until the engine has answered.
      if (!view) return;
      if (view.matches === 0) {
        const text = view.why ?? words.board.whyUnavailable(nameOf(piece), signName(sign));
        setStep({ kind: "why", held: piece, chart, text });
        setSpoken(text);
        return;
      }
      change(
        put(arrangement, {
          body: piece.piece,
          chart,
          sign: target,
          wish: old?.wish ?? "must",
        }),
      );
      if (from) flight.current = { from, square: { chart, sign }, body };
    }
    setStep({ kind: "placed", held: { ...piece, from: chart } });
    setSpoken(words.board.placed(nameOf(piece), signName(sign), terms.charts[chart]));
  };

  const drag = useDrag({
    onLift: pickUp,
    onTab: show,
    onDrop: (piece, place, from) => {
      if (place === "tray") {
        if (piece.from) setFree(piece);
        else setStep({ kind: "start" });
      } else if (place) setDown(piece, place, from);
      else setStep(piece.from ? { kind: "placed", held: piece } : { kind: "held", held: piece });
    },
  });

  const onPick = (piece: Piece, event: MouseEvent): void => {
    if (drag.swallowClick()) return;
    if (held?.piece === piece) {
      setStep({ kind: "start" });
      return;
    }
    const from = placementOf(arrangement, piece, visible) ? visible : undefined;
    pickUp(lift(piece, from));
    // On a short phone the tray lies below the board, and the lit squares must be seen.
    if (!wide) {
      const behavior = matchMedia(STILL).matches ? "instant" : "smooth";
      slides.current?.parentElement?.scrollIntoView({ block: "nearest", behavior });
    }
    // Without a pointer the next thing to do is on the board, so the focus goes there.
    if (event.detail === 0) {
      const open = squares[piece]?.squares[visible].find((s) => s.matches > 0);
      if (open) focusOn(`[data-square="${visible}-${open.sign}"]`);
    }
  };

  const onPress = (chart: BoardChart, sign: SignNumber): void => {
    if (drag.swallowClick()) return;
    if (held) {
      const token = document.querySelector(
        held.from
          ? `[data-square^="${held.from}-"] [data-token="${held.end ?? held.piece}"]`
          : `[data-piece="${held.piece}"] [data-token="${held.end ?? held.piece}"]`,
      );
      setDown(held, { chart, sign }, token?.getBoundingClientRect());
      return;
    }
    const pieces = standingIn(arrangement, chart, sign);
    const [only] = pieces;
    if (pieces.length > 1) {
      setStep({ kind: "choose", chart, sign, pieces });
      setSpoken(words.board.chooseOne);
    } else if (only) pickUp(lift(only.body, chart));
    else {
      setStep({ kind: "start" });
      setSpoken(words.board.start);
    }
  };

  const onSquareDown = (event: PointerEvent<HTMLElement>, chart: BoardChart): void => {
    // A tile is small for a finger, so a square with only one can be held anywhere.
    const tiles = event.currentTarget.querySelectorAll<HTMLElement>("[data-token]");
    const touched = (event.target as Element).closest<HTMLElement>("[data-token]");
    const token = (touched ?? (tiles.length === 1 ? tiles[0] : undefined))?.dataset.token;
    if (token) drag.start(event, lift(token as Parameters<typeof lift>[0], chart));
  };

  const onSquareKey = (event: KeyboardEvent, chart: BoardChart, sign: SignNumber): void => {
    if (event.key === "Escape") putBack();
    if (event.key !== "Delete" && event.key !== "Backspace") return;
    const [piece] = standingIn(arrangement, chart, sign);
    if (piece) setFree(lift(piece.body, chart));
  };

  const setFree = (piece: Held): void => {
    if (piece.from) change(free(arrangement, piece.piece, piece.from));
    setStep({ kind: "start" });
    setSpoken(words.board.freed(nameOf(piece)));
  };

  /** Puts the Moon where it fits most often, to show in one tap what the board does. */
  const showMe = (): void => {
    const best = [...(squares.moon?.squares.D1 ?? [])].sort((a, b) => b.matches - a.matches)[0];
    const token = document.querySelector('[data-piece="moon"] [data-token]');
    if (best?.matches) {
      setDown({ piece: "moon" }, { chart: "D1", sign: best.sign }, token?.getBoundingClientRect());
    }
  };

  const face = (chart: BoardChart, sign: SignNumber): SquareFace => {
    const pieces = standingIn(arrangement, chart, sign);
    const tokens = pieces.map(({ body, wish: kind }) => (
      <Token key={body} body={body} wish={kind} />
    ));
    const names = pieces.map(({ body }) => terms.bodies[body].name).join(", ");
    const name = signName(sign);
    const view = held && squares[held.piece];
    if (!held || !view) {
      const label = names ? words.board.squareWith(name, names) : words.board.squareEmpty(name);
      return { label, tokens };
    }
    const target = targetSign(held, sign);
    const matches = view.squares[chart].find((s) => s.sign === target)?.matches ?? 0;
    const label = matches ? words.board.squareFree(name, matches) : words.board.squareClosed(name);
    return {
      className: matches ? "is-lit" : "is-dim",
      label: names ? `${label}. ${names}` : label,
      mark: matches ? (
        <span className="square-count" aria-hidden="true">
          {matches > 999 ? "999+" : matches}
        </span>
      ) : null,
      tokens,
    };
  };

  const courtyard = (chart: BoardChart) => {
    if (step.kind === "why" && (step.chart === chart || (!wide && chart === visible))) {
      return <OpenCourtyard title={nameOf(step.held)} text={step.text} />;
    }
    if (wide && chart !== "D1") {
      const text = chart === "D9" ? words.board.finer.D9 : words.board.finer.D10;
      return <OpenCourtyard title={terms.charts[chart]} text={text} />;
    }
    if (held) {
      const only = lockedSign(squares, held.piece);
      const text = only ? words.board.heldLocked(nameOf(held), signName(only)) : words.board.held;
      return <OpenCourtyard title={nameOf(held)} text={text} />;
    }
    if (window) return <DatePage window={window} />;
    if (found.state === "searching") return <OpenCourtyard title={words.results.searching} busy />;
    if (found.state === "finished") return <OpenCourtyard title={words.results.suggestions} />;
    if (game.waiting) return <OpenCourtyard title={words.board.courtyard} />;
    return <OpenCourtyard title={words.board.courtyard} text={words.board.start} />;
  };

  const wideDates = look.span !== "decade" && look.span !== "own";
  const empty = arrangement.length === 0;

  return (
    <div className={`board-screen ${game.waiting ? "is-asked" : ""}`}>
      <h1>{words.board.title}</h1>
      <p className="unseen" role="status">
        {spoken}
      </p>
      {linkBroken && <p className="note">{words.share.unreadable}</p>}

      <div className="area-ask">
        <AskBox
          current={boardOf(arrangementOf(asking), asking.look)}
          onFill={(asked) => {
            setBeforeAsk(asking);
            setStep({ kind: "start" });
            onGame(withQuestion(asking, asked));
            scrollTo(0, 0);
          }}
          waiting={game.waiting}
          onUndo={() => beforeAsk && onGame(beforeAsk)}
          onStar={
            starMissing
              ? (nakshatra) => {
                  onGame({ ...game, look: { ...look, purpose: { kind: "opening", nakshatra } } });
                }
              : undefined
          }
        />
      </div>

      <div className="area-board">
        {game.boards.length > 1 && (
          <div className="bar any-of">
            <button
              type="button"
              className="step"
              aria-label={words.board.previousBoard}
              disabled={game.shown === 0}
              onClick={() => onGame({ ...game, shown: game.shown - 1 })}
            >
              <Arrow back />
            </button>
            <span>{words.board.anyOf(game.shown + 1, game.boards.length)}</span>
            <button
              type="button"
              className="step"
              aria-label={words.board.nextBoard}
              disabled={game.shown === game.boards.length - 1}
              onClick={() => onGame({ ...game, shown: game.shown + 1 })}
            >
              <Arrow />
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => onGame({ ...game, boards: [arrangement], shown: 0 })}
            >
              {words.board.onlyThis}
            </button>
          </div>
        )}
        {!wide && (
          // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
          <div className="tabs" role="group" aria-label={words.board.charts}>
            {BOARD_CHARTS.map((chart) => (
              <button
                key={chart}
                type="button"
                className="tab"
                data-tab={chart}
                aria-pressed={chart === visible}
                onClick={() => show(chart)}
              >
                {terms.charts[chart]}
                {arrangement.some((p) => p.chart === chart) && <i className="tab-dot" />}
              </button>
            ))}
          </div>
        )}
        <div
          ref={slides}
          className="charts"
          onScroll={(event) => {
            const { scrollLeft, clientWidth } = event.currentTarget;
            const chart = BOARD_CHARTS[Math.round(scrollLeft / clientWidth)];
            if (!wide && chart && Math.abs((scrollLeft / clientWidth) % 1) < 0.02)
              setVisible(chart);
          }}
        >
          {BOARD_CHARTS.map((chart) => (
            <div key={chart} className={`slide slide-${chart}`}>
              <Ring
                name={chart}
                label={words.board.chart(terms.charts[chart])}
                face={(sign) => face(chart, sign)}
                courtyard={courtyard(chart)}
                onPress={(sign) => onPress(chart, sign)}
                onPointerDown={(event) => onSquareDown(event, chart)}
                onKey={(event, sign) => onSquareKey(event, chart, sign)}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="area-tray">
        {game.waiting ? (
          <div className="bar">
            <button
              type="button"
              className="button"
              disabled={starMissing}
              onClick={() => onGame({ ...game, waiting: false })}
            >
              {words.ask.confirm}
            </button>
          </div>
        ) : empty && found.state === "idle" ? (
          <div className="bar">
            {!held && (
              <button type="button" className="quiet" onClick={showMe} disabled={!squares.moon}>
                {words.board.showMe(terms.bodies.moon.name)}
              </button>
            )}
          </div>
        ) : (
          <ResultBar
            found={found}
            index={index}
            onIndex={(to) => setPicked({ searchKey, index: to })}
            onSeeAll={() => {
              results.current?.scrollIntoView({ block: "start" });
              results.current?.focus({ preventScroll: true });
            }}
          />
        )}
        <Tray
          arrangement={arrangement}
          squares={squares}
          held={held}
          onPick={onPick}
          onPointerDown={drag.start}
        />
        <Guide
          step={step}
          arrangement={arrangement}
          onWish={(piece, to) => {
            if (piece.from) change(wish(arrangement, piece.piece, piece.from, to));
          }}
          onFree={setFree}
          onPutBack={putBack}
          onLift={(body, from) => pickUp(lift(body, from))}
        />
      </div>

      <div className="area-look">
        <LookPanel look={look} today={today} onChange={(next) => onGame({ ...game, look: next })} />
      </div>

      <div className="area-results">
        <Results
          key={searchKey}
          found={found}
          idle={idle}
          index={index}
          panelRef={results}
          onIndex={(to) => {
            setPicked({ searchKey, index: to });
            if (!wide) slides.current?.scrollIntoView({ block: "center" });
          }}
          onOpenDay={onOpenDay}
          onBoard={(next) => onGame(withBoards(game, [next], false))}
          onWiden={
            wideDates
              ? () => onGame({ ...game, look: { ...look, ...spanFrom(today, "decade") } })
              : undefined
          }
        />
      </div>

      <div className="area-more">
        {!empty && <People title={words.people.boardTitle} subject={board} />}
        {!empty && <Share boards={game.boards} />}
        {!empty && (
          <button
            type="button"
            className="quiet"
            onClick={() => {
              setStep({ kind: "start" });
              setSpoken(words.board.cleared);
              onGame({ ...game, boards: [[]], shown: 0, waiting: false });
            }}
          >
            {words.board.clear}
          </button>
        )}
      </div>
    </div>
  );
}

function focusOn(selector: string): void {
  document.querySelector<HTMLElement>(selector)?.focus();
}
