import type { MouseEvent, PointerEvent } from "react";
import type { SignNumber } from "../../present/contract.ts";
import { type Arrangement, type Held, lift, PIECES, type Piece } from "../state/arrangement.ts";
import { useUi } from "../ui.tsx";
import { Token } from "./token.tsx";
import type { Squares } from "./use-search.ts";

/** The planets waiting beside the board. Rahu and Ketu are one piece with two ends (BOARD-004). */
export function Tray({
  arrangement,
  squares,
  held,
  onPick,
  onPointerDown,
}: {
  readonly arrangement: Arrangement;
  readonly squares: Squares;
  readonly held: Held | undefined;
  onPick(piece: Piece, event: MouseEvent): void;
  onPointerDown(event: PointerEvent<HTMLElement>, held: Held): void;
}) {
  const { words, terms } = useUi();
  const nameOf = (piece: Piece): string =>
    piece === "rahu"
      ? words.board.pair(terms.bodies.rahu.name, terms.bodies.ketu.name)
      : terms.bodies[piece].name;

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields, these are pieces
    <div className="tray" data-tray="" role="group" aria-label={words.board.tray}>
      {PIECES.map((piece) => {
        const placed = arrangement.filter((p) => p.body === piece);
        const only = lockedSign(squares, piece);
        const signName = (sign: SignNumber): string => terms.signs[sign - 1]?.name ?? "";
        const label = placed.length
          ? words.board.pieceOn(
              nameOf(piece),
              placed
                .map((p) => words.board.inSign(terms.charts[p.chart], signName(p.sign)))
                .join(", "),
            )
          : only
            ? words.board.pieceLocked(nameOf(piece), signName(only))
            : words.board.pieceFree(nameOf(piece));
        const className = [
          "piece",
          piece === "rahu" ? "piece-pair" : "",
          placed.length ? "is-placed" : "",
          only ? "is-locked" : "",
          held?.piece === piece ? "is-held" : "",
        ].join(" ");
        return (
          <button
            key={piece}
            type="button"
            className={className}
            title={nameOf(piece)}
            data-piece={piece}
            aria-pressed={held?.piece === piece}
            onClick={(event) => onPick(piece, event)}
            onPointerDown={(event) => {
              const end = (event.target as Element).closest<HTMLElement>("[data-token=ketu]");
              onPointerDown(event, lift(end ? "ketu" : piece));
            }}
          >
            {/* The tiles show only the start of a name, so the full words are written beside them. */}
            <span className="unseen">{label}</span>
            <Token body={piece} picture />
            {piece === "rahu" && <Token body="ketu" picture />}
            {only && <Lock />}
          </button>
        );
      })}
    </div>
  );
}

/** The one sign a piece stays in for the whole date range, or undefined when it can move. */
export function lockedSign(squares: Squares, piece: Piece): SignNumber | undefined {
  const view = squares[piece];
  if (!view?.locked) return undefined;
  return view.squares.D1.find((square) => square.matches > 0)?.sign;
}

function Lock() {
  return (
    <svg className="lock" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}
