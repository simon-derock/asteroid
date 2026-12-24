import { describe, expect, it } from "vitest";
import { keepPlace, readLanguage, readPlace, readTheme } from "./preferences.ts";
import { ADDRESS, readRoute } from "./route.ts";
import type { Store } from "./storage.ts";

function holding(value: string | null): Store {
  return { getItem: () => value, setItem: () => undefined, removeItem: () => undefined };
}

describe("route", () => {
  it("BOARD-010 reads the board out of the address", () => {
    expect(readRoute("#/board/1.jua04m")).toEqual({ screen: "board", link: "1.jua04m" });
    expect(readRoute("#/board/")).toEqual({ screen: "board" });
  });

  it("opens each screen by its own address, and the board for any other", () => {
    for (const [screen, address] of Object.entries(ADDRESS)) {
      expect(readRoute(address)).toEqual({ screen });
    }
    for (const address of ["", "#", "#/", "#/nothing", "#day"]) {
      expect(readRoute(address)).toEqual({ screen: "board" });
    }
  });
});

describe("preferences", () => {
  it("L10N-001 starts in Tamil on a Tamil device, and afterwards in the chosen language", () => {
    expect(readLanguage(holding(null), ["en-IN", "ta-IN"])).toBe("ta");
    expect(readLanguage(holding(null), ["en-IN", "hi"])).toBe("en");
    expect(readLanguage(holding("en"), ["ta"])).toBe("en");
    expect(readLanguage(holding("fr"), ["ta-LK"])).toBe("ta");
  });

  it("ignores what it cannot read", () => {
    expect(readTheme(holding("purple"))).toBe("auto");
    expect(readTheme(holding("dark"))).toBe("dark");
    for (const text of [null, "{", "null", '{"id": 5}']) {
      expect(readPlace(holding(text))).toBeUndefined();
    }
  });

  it("remembers the last place of a search", () => {
    const held = new Map<string, string>();
    const store: Store = {
      getItem: (key) => held.get(key) ?? null,
      setItem: (key, value) => void held.set(key, value),
      removeItem: () => undefined,
    };
    const place = {
      id: "1",
      name: "A",
      detail: "",
      latitude: 1,
      longitude: 2,
      zone: "Asia/Kolkata",
    };
    keepPlace(store, place);
    expect(readPlace(store)).toEqual(place);
    expect([...held.keys()].every((key) => key.startsWith("asteroid"))).toBe(true);
  });
});
