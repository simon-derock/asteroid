import { type PointerEvent as ReactPointerEvent, useEffect, useRef } from "react";
import type { BoardChart, SignNumber } from "../../present/contract.ts";
import type { Held } from "../state/arrangement.ts";

/** Movement in pixels that turns a tap into a drag. */
const SLOP = 7;

export interface Square {
  readonly chart: BoardChart;
  readonly sign: SignNumber;
}

interface Handlers {
  onLift(held: Held): void;
  /**
   * `square` is undefined when the piece was let go outside every square.
   * `from` is where the piece was let go.
   */
  onDrop(held: Held, square: Square | undefined, from: DOMRect): void;
  /** The piece passes over the tab of another chart. */
  onTab(chart: BoardChart): void;
}

/**
 * Dragging with one finger, a pen or a mouse. The piece under the finger is a copy that moves
 * outside React, so a slow phone does not redraw the board for every pixel.
 */
export function useDrag(handlers: Handlers) {
  const latest = useRef(handlers);
  const stop = useRef<(() => void) | undefined>(undefined);
  /** A drag ends with a click event on some browsers. It must not count as a tap. */
  const justDragged = useRef(false);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => () => stop.current?.(), []);

  const start = (event: ReactPointerEvent<HTMLElement>, held: Held): void => {
    justDragged.current = false;
    if (event.button !== 0 || !event.isPrimary) return;
    const token = event.currentTarget.querySelector<HTMLElement>("[data-token]");
    const source =
      (event.target as Element).closest<HTMLElement>("[data-token]") ??
      token ??
      event.currentTarget;
    const from = { x: event.clientX, y: event.clientY };
    const id = event.pointerId;
    const box = source.getBoundingClientRect();
    let copy: HTMLElement | undefined;
    let over: Element | undefined;

    const at = (e: PointerEvent): Element | undefined =>
      document.elementFromPoint(e.clientX, e.clientY) ?? undefined;

    const mark = (next: Element | undefined): void => {
      if (next === over) return;
      over?.classList.remove("is-over");
      next?.classList.add("is-over");
      over = next;
    };

    const move = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      const x = e.clientX - from.x;
      const y = e.clientY - from.y;
      if (!copy) {
        if (Math.hypot(x, y) < SLOP) return;
        copy = source.cloneNode(true) as HTMLElement;
        copy.classList.add("in-hand");
        copy.removeAttribute("data-token");
        copy.setAttribute("aria-hidden", "true");
        copy.style.left = `${box.left}px`;
        copy.style.top = `${box.top}px`;
        copy.style.width = `${box.width}px`;
        copy.style.height = `${box.height}px`;
        document.body.append(copy);
        latest.current.onLift(held);
      }
      copy.style.transform = `translate(${x}px, ${y}px) scale(1.12)`;
      const below = at(e);
      mark(below?.closest("[data-square]") ?? undefined);
      const tab = below?.closest<HTMLElement>("[data-tab]")?.dataset.tab;
      if (tab) latest.current.onTab(tab as BoardChart);
    };

    const end = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      if (copy) {
        justDragged.current = true;
        const square = e.type === "pointerup" ? at(e)?.closest<HTMLElement>("[data-square]") : null;
        latest.current.onDrop(
          held,
          square ? readSquare(square) : undefined,
          copy.getBoundingClientRect(),
        );
      }
      finish();
    };

    const finish = (): void => {
      mark(undefined);
      copy?.remove();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      stop.current = undefined;
    };

    stop.current?.();
    stop.current = finish;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  /** True once after a drag, for the click that follows it. */
  const swallowClick = (): boolean => {
    const swallow = justDragged.current;
    justDragged.current = false;
    return swallow;
  };

  return { start, swallowClick };
}

function readSquare(element: HTMLElement): Square | undefined {
  const [chart, sign] = (element.dataset.square ?? "").split("-");
  return chart && sign
    ? { chart: chart as BoardChart, sign: Number(sign) as SignNumber }
    : undefined;
}
