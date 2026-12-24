import { describe, expect, it } from "vitest";
import {
  deleteAllCharts,
  deleteChart,
  type SavedChart,
  type Store,
  saveChart,
  savedCharts,
} from "./storage.ts";

function memory(): Store & { readonly held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  };
}

const chart = (id: string): SavedChart => ({
  id,
  name: `Invented ${id}`,
  birth: {
    place: { id: "1", name: "A", detail: "B", latitude: 1, longitude: 2, zone: "Asia/Kolkata" },
    when: { date: "2001-02-03", time: "04:05" },
  },
});

describe("storage", () => {
  it("PRIV-004 keeps charts on the device, newest first and once each", () => {
    const store = memory();
    saveChart(store, chart("a"));
    saveChart(store, chart("b"));
    saveChart(store, chart("a"));
    expect(savedCharts(store).map((c) => c.id)).toEqual(["a", "b"]);
    expect(deleteChart(store, "a").map((c) => c.id)).toEqual(["b"]);
  });

  it("PRIV-004 deletes every chart in one step and leaves nothing behind", () => {
    const store = memory();
    saveChart(store, chart("a"));
    saveChart(store, chart("b"));
    expect(deleteAllCharts(store)).toEqual([]);
    expect(store.held.size).toBe(0);
  });

  it("shows nothing when the stored text is damaged", () => {
    const store = memory();
    for (const text of ["{", "{}", "null", '[null, {"id": 1}, {"id": "a", "name": "b"}]']) {
      for (const key of ["asteroid.charts.v1"]) store.held.set(key, text);
      expect(savedCharts(store)).toEqual([]);
    }
  });

  it("goes on without storage, and never claims a chart was saved", () => {
    const refuse = (): never => {
      throw new Error("blocked");
    };
    const blocked: Store = { getItem: refuse, setItem: refuse, removeItem: refuse };
    expect(saveChart(blocked, chart("a"))).toEqual([]);
    expect(deleteAllCharts(blocked)).toEqual([]);
    const full: Store = { ...memory(), setItem: refuse };
    expect(saveChart(full, chart("a"))).toEqual([]);
  });
});
