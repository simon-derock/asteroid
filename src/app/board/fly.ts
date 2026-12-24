import { STILL } from "../parts/media.ts";

const MOVE = { duration: 220, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)" };
const SETTLE = { duration: 200, easing: "ease-out" };

/** Where a tile stands, seen from the corner of its own square. */
interface Spot {
  readonly left: number;
  readonly top: number;
  readonly width: number;
}

/**
 * Lets a tile travel from where it was let go to its new square, where it lands with a small
 * knock. A copy travels, because the charts scroll sideways and would cut the real one off.
 */
export function fly(from: DOMRect, target: HTMLElement): void {
  if (matchMedia(STILL).matches) return;
  const to = target.getBoundingClientRect();
  const copy = target.cloneNode(true) as HTMLElement;
  copy.classList.add("in-hand");
  copy.removeAttribute("data-token");
  copy.setAttribute("aria-hidden", "true");
  copy.style.left = `${to.left}px`;
  copy.style.top = `${to.top}px`;
  copy.style.width = `${to.width}px`;
  copy.style.height = `${to.height}px`;
  document.body.append(copy);
  target.classList.add("is-landing");
  const start = `translate(${from.left - to.left + (from.width - to.width) / 2}px, ${
    from.top - to.top + (from.height - to.height) / 2
  }px) scale(${from.width / to.width})`;
  const flight = copy.animate([{ transform: start }, { transform: "none" }], MOVE);
  const land = (): void => {
    copy.remove();
    target.classList.remove("is-landing");
  };
  flight.addEventListener("finish", () => {
    land();
    target.animate(
      [{ transform: "scale(1.14)" }, { transform: "scale(0.95)" }, { transform: "none" }],
      SETTLE,
    );
  });
  flight.addEventListener("cancel", land);
}

/**
 * The tiles that stay in a square slide together or apart when one comes or goes, instead of
 * jumping. Returns where they stand now, to be handed in the next time.
 */
export function makeRoom(
  charts: HTMLElement,
  before: ReadonlyMap<string, Spot>,
): ReadonlyMap<string, Spot> {
  const now = new Map<string, Spot>();
  const still = matchMedia(STILL).matches;
  for (const tile of charts.querySelectorAll<HTMLElement>("[data-square] [data-token]")) {
    const square = tile.closest<HTMLElement>("[data-square]");
    if (!square) continue;
    const name = `${square.dataset.square} ${tile.dataset.token}`;
    const spot = { left: tile.offsetLeft, top: tile.offsetTop, width: tile.offsetWidth };
    now.set(name, spot);
    const old = before.get(name);
    if (still || !old || !spot.width) continue;
    if (old.left === spot.left && old.top === spot.top && old.width === spot.width) continue;
    const start = `translate(${old.left - spot.left}px, ${old.top - spot.top}px) scale(${
      old.width / spot.width
    })`;
    tile.animate(
      [
        { transform: start, transformOrigin: "0 0" },
        { transform: "none", transformOrigin: "0 0" },
      ],
      SETTLE,
    );
  }
  return now;
}
