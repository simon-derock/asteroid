import { type PointerEvent as ReactPointerEvent, useEffect, useRef } from "react";
import type { BoardChart, SignNumber } from "../../present/contract.ts";
import { STILL } from "../parts/media.ts";
import type { Held } from "../state/arrangement.ts";

/** Movement in pixels that turns a tap into a drag. */
const SLOP = 7;
/** The width of a tile in the hand. It is small, so the square below it can be seen. */
const HAND = 36;
/** The most that a tile leans into its movement, in degrees. */
const LEAN = 14;

export interface Square {
  readonly chart: BoardChart;
  readonly sign: SignNumber;
}

interface Handlers {
  onLift(held: Held): void;
  /**
   * `place` is undefined when the piece was let go outside every square and the tray.
   * `from` is where the piece was let go.
   */
  onDrop(held: Held, place: Square | "tray" | undefined, from: DOMRect): void;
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
    let last = event.clientX;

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
        copy.querySelector(".emblem")?.remove();
        copy.style.left = `${from.x - HAND / 2}px`;
        copy.style.top = `${from.y - HAND / 2}px`;
        copy.style.width = `${HAND}px`;
        copy.style.height = `${HAND}px`;
        document.body.append(copy);
        // It shrinks from the size it had into the hand.
        if (!matchMedia(STILL).matches) {
          copy.animate([{ scale: box.width / HAND }, { scale: 1 }], { duration: 140 });
        }
        source.classList.add("is-away");
        latest.current.onLift(held);
      }
      copy.style.translate = `${x}px ${y}px`;
      // It leans the way it is pulled, and hangs a little when it rests.
      const lean = matchMedia(STILL).matches ? 0 : -4 + (e.clientX - last) * 1.2;
      copy.style.rotate = `${Math.max(-LEAN, Math.min(LEAN, lean))}deg`;
      last = e.clientX;
      const below = at(e);
      mark(below?.closest("[data-square], [data-tray]") ?? undefined);
      const tab = below?.closest<HTMLElement>("[data-tab]")?.dataset.tab;
      if (tab) latest.current.onTab(tab as BoardChart);
    };

    const end = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      if (copy) {
        justDragged.current = true;
        const below = e.type === "pointerup" ? at(e) : undefined;
        const square = below?.closest<HTMLElement>("[data-square]");
        const place = below?.closest("[data-tray]")
          ? "tray"
          : square
            ? readSquare(square)
            : undefined;
        latest.current.onDrop(held, place, copy.getBoundingClientRect());
      }
      finish();
    };

    const finish = (): void => {
      mark(undefined);
      copy?.remove();
      source.classList.remove("is-away");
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
