import { useSyncExternalStore } from "react";

/** Wide enough for three charts side by side (BOARD-009). It follows the reader's text size. */
export const WIDE = "(min-width: 64em)";
export const STILL = "(prefers-reduced-motion: reduce)";

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const list = matchMedia(query);
      list.addEventListener("change", changed);
      return () => list.removeEventListener("change", changed);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}
