import { type KeyboardEvent, type ReactNode, useState } from "react";
import type { SignNumber } from "../../present/contract.ts";
import { neighbour, SIGNS } from "../state/ring.ts";
import { useUi } from "../ui.tsx";

export interface SquareFace {
  readonly className?: string;
  /** What a screen reader says for the whole square. */
  readonly label: string;
  /** Hidden from a screen reader, which hears the label. */
  readonly mark?: ReactNode;
  readonly tokens: ReactNode;
}

/**
 * The South Indian chart (CHART-002): twelve fixed squares around an open courtyard.
 * With `onPress` the squares are buttons, and the arrow keys walk around the ring.
 */
export function Ring({
  name,
  label,
  face,
  courtyard,
  onPress,
  onKey,
  onPointerDown,
}: {
  /** Goes into `data-square`, such as `D1-4`. */
  readonly name: string;
  readonly label: string;
  face(sign: SignNumber): SquareFace;
  readonly courtyard: ReactNode;
  onPress?(sign: SignNumber): void;
  onKey?(event: KeyboardEvent<HTMLButtonElement>, sign: SignNumber): void;
  onPointerDown?(event: React.PointerEvent<HTMLButtonElement>, sign: SignNumber): void;
}) {
  const { terms } = useUi();
  const [current, setCurrent] = useState<SignNumber>(12);

  const inside = (sign: SignNumber, { mark, tokens }: SquareFace) => (
    <>
      <span className="square-name" aria-hidden="true">
        <span className="long">{terms.signs[sign - 1]?.name}</span>
        <span className="brief">{terms.signs[sign - 1]?.short}</span>
      </span>
      {mark}
      <span className="square-tokens" aria-hidden="true">
        {tokens}
      </span>
    </>
  );

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields, this is a chart
    <div className="ring" role="group" aria-label={label}>
      {SIGNS.map((sign) => {
        const look = face(sign);
        const shared = {
          className: `square at-${sign} ${look.className ?? ""}`,
          "data-square": `${name}-${sign}`,
        };
        if (!onPress) {
          return (
            <div key={sign} role="img" aria-label={look.label} {...shared}>
              {inside(sign, look)}
            </div>
          );
        }
        return (
          <button
            key={sign}
            type="button"
            {...shared}
            tabIndex={sign === current ? 0 : -1}
            onFocus={() => setCurrent(sign)}
            onClick={() => onPress(sign)}
            onPointerDown={(event) => onPointerDown?.(event, sign)}
            onKeyDown={(event) => {
              const next = neighbour(sign, event.key);
              if (next) {
                event.preventDefault();
                event.currentTarget.parentElement
                  ?.querySelector<HTMLElement>(`[data-square="${name}-${next}"]`)
                  ?.focus();
              }
              onKey?.(event, sign);
            }}
          >
            {/* The marks in the square are short, so the full words are written beside them. */}
            <span className="unseen">{look.label}</span>
            {inside(sign, look)}
          </button>
        );
      })}
      <div className="courtyard">{courtyard}</div>
    </div>
  );
}
