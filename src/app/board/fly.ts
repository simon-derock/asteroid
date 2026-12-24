import { STILL } from "../parts/media.ts";

const MOVE = { duration: 260, easing: "cubic-bezier(0.645, 0.045, 0.355, 1)" };

/**
 * Lets a piece travel from where it was to its new square, so the eye can follow it. A copy
 * travels, because the charts scroll sideways and would cut the real one off at their edge.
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
  }px)`;
  const flight = copy.animate([{ transform: start }, { transform: "none" }], MOVE);
  const land = (): void => {
    copy.remove();
    target.classList.remove("is-landing");
  };
  flight.addEventListener("finish", land);
  flight.addEventListener("cancel", land);
}
