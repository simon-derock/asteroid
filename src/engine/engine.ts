import type { Engine, Language } from "../present/contract.ts";
import { chartOf } from "./birth.ts";
import { type EngineData, load } from "./data.ts";
import { dayOn } from "./day.ts";

/** What is connected so far. */
export type Connected = Pick<Engine, "setLanguage" | "day" | "chart">;

/**
 * Joins every part behind the contract. It returns at once: the first answer waits until the data
 * is ready. If the data cannot be used, every call says why.
 *
 * Each call answers in the language that was set when it was made.
 */
export function createEngine(data: EngineData): Connected {
  let language: Language = "ta";
  const loading = load(data);
  // Every call reports a failure, so it is not also an unhandled one.
  loading.catch(() => undefined);

  return {
    async setLanguage(next) {
      language = next;
    },
    async day(place, date) {
      const spoken = language;
      return dayOn(await loading, place, date, spoken);
    },
    async chart(birth) {
      const spoken = language;
      return chartOf(await loading, birth, spoken);
    },
  };
}
