import type { BirthInput } from "../../present/contract.ts";

// Everything here stays on this device (PRIV-001, PRIV-004).

export interface SavedChart {
  readonly id: string;
  readonly name: string;
  readonly birth: BirthInput;
}

/** The part of localStorage in use. It can be missing or full, so nothing here may throw. */
export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const CHARTS = "asteroid.charts.v1";

export function savedCharts(store: Store): readonly SavedChart[] {
  try {
    const found: unknown = JSON.parse(store.getItem(CHARTS) ?? "[]");
    return Array.isArray(found) ? found.filter(isSavedChart) : [];
  } catch {
    return [];
  }
}

/** Returns what is stored afterwards, which is the old list when the device has no room. */
export function saveChart(store: Store, chart: SavedChart): readonly SavedChart[] {
  const others = savedCharts(store).filter((c) => c.id !== chart.id);
  return write(store, [chart, ...others]);
}

export function deleteChart(store: Store, id: string): readonly SavedChart[] {
  return write(
    store,
    savedCharts(store).filter((c) => c.id !== id),
  );
}

/** One step, nothing left behind (PRIV-004). */
export function deleteAllCharts(store: Store): readonly SavedChart[] {
  try {
    store.removeItem(CHARTS);
  } catch {
    // Without storage there was nothing to delete.
  }
  return savedCharts(store);
}

function write(store: Store, charts: readonly SavedChart[]): readonly SavedChart[] {
  try {
    store.setItem(CHARTS, JSON.stringify(charts));
  } catch {
    // Full or blocked: the caller shows what is really stored.
  }
  return savedCharts(store);
}

function isSavedChart(value: unknown): value is SavedChart {
  const chart = value as SavedChart | null;
  return (
    typeof chart?.id === "string" &&
    typeof chart.name === "string" &&
    typeof chart.birth?.when?.date === "string" &&
    typeof chart.birth.when.time === "string" &&
    typeof chart.birth.place?.zone === "string"
  );
}

/** This device's storage, or an empty one that forgets when the browser blocks it. */
export function deviceStore(): Store {
  try {
    return localStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
  }
}
