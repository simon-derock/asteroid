import { useLayoutEffect, useState } from "react";

/** The screens with a tab of their own. */
export type Tab = "board" | "day" | "birth" | "about";
/** The comparison belongs to the board and is opened from there. */
export type Screen = Tab | "compare";

export interface Route {
  readonly screen: Screen;
  /** The board written in the address, if there is one. */
  readonly link?: string;
}

export const ADDRESS: Readonly<Record<Screen, string>> = {
  board: "#/",
  day: "#/day",
  birth: "#/birth",
  about: "#/about",
  compare: "#/compare",
};

/** An unknown address leads to the board. */
export function readRoute(hash: string): Route {
  const [, name, link] = hash.split("/");
  if (name === "day" || name === "birth" || name === "about" || name === "compare") {
    return { screen: name };
  }
  return name === "board" && link ? { screen: "board", link } : { screen: "board" };
}

/**
 * The route of the last visit. Rewriting the address in place is not a visit, so a board that is
 * being changed never reads itself back. The object is new for every visit, also to the same address.
 */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => readRoute(location.hash));
  // Before the first paint, so no visit is missed.
  useLayoutEffect(() => {
    const visit = (): void => setRoute(readRoute(location.hash));
    addEventListener("hashchange", visit);
    return () => removeEventListener("hashchange", visit);
  }, []);
  return route;
}
