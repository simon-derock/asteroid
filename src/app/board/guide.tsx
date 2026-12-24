import type { BoardChart, SignNumber, Wish } from "../../present/contract.ts";
import { Choice } from "../parts/controls.tsx";
import { type Arrangement, type Drawn, type Held, placementOf } from "../state/arrangement.ts";
import { useUi } from "../ui.tsx";
import { Token } from "./token.tsx";

/** Where the user is in the game. Every step says what can be done next. */
export type Step =
  | { readonly kind: "start" }
  | { readonly kind: "held"; readonly held: Held }
  /** A dimmed square was tapped, and it explains itself (BOARD-003). */
  | { readonly kind: "why"; readonly held: Held; readonly chart: BoardChart; readonly text: string }
  | { readonly kind: "placed"; readonly held: Held }
  /** Several pieces stand in the square that was tapped. */
  | {
      readonly kind: "choose";
      readonly chart: BoardChart;
      readonly sign: SignNumber;
      readonly pieces: readonly Drawn[];
    };

export function heldIn(step: Step): Held | undefined {
  return step.kind === "held" || step.kind === "why" ? step.held : undefined;
}

/** The controls for the piece in hand or just placed (BOARD-007). */
export function Guide({
  step,
  arrangement,
  onWish,
  onFree,
  onPutBack,
  onLift,
}: {
  readonly step: Step;
  readonly arrangement: Arrangement;
  onWish(held: Held, wish: Wish): void;
  onFree(held: Held): void;
  onPutBack(): void;
  onLift(body: Drawn["body"], from: BoardChart): void;
}) {
  const { words, terms } = useUi();
  if (step.kind === "start") return null;
  if (step.kind === "choose") {
    return (
      <div className="guide">
        <p>{words.board.chooseOne}</p>
        <div className="guide-pieces">
          {step.pieces.map(({ body, wish }) => (
            <button
              key={body}
              type="button"
              className="piece"
              onClick={() => onLift(body, step.chart)}
            >
              <span className="unseen">{terms.bodies[body].name}</span>
              <Token body={body} wish={wish} picture />
            </button>
          ))}
        </div>
      </div>
    );
  }

  const { held } = step;
  const placed = held.from && placementOf(arrangement, held.piece, held.from);
  const name =
    held.piece === "rahu"
      ? words.board.pair(terms.bodies.rahu.name, terms.bodies.ketu.name)
      : terms.bodies[held.piece].name;
  return (
    <div className="guide">
      {placed && (
        <Choice
          label={words.board.wish(name)}
          options={[
            { id: "must", label: words.board.must },
            { id: "prefer", label: words.board.prefer },
            { id: "free", label: words.board.free },
          ]}
          value={placed.wish}
          onChange={(to) => (to === "free" ? onFree(held) : onWish(held, to))}
        />
      )}
      {step.kind !== "placed" && (
        <button type="button" className="quiet" onClick={onPutBack}>
          {words.board.putBack}
        </button>
      )}
      {placed && <p className="hint">{words.board.wishHint}</p>}
    </div>
  );
}
