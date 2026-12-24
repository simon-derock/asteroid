import { BODIES } from "../ephemeris/index.ts";
import { CHARTS } from "../rules/index.ts";
import type { SkyFact, SkyIndex } from "../solver/index.ts";
import { type Interval, interval, type UtcMs, utcMs } from "../units/instant.ts";

const YEAR_MS = 365.25 * 86_400_000;
/** The years that most searches ask for: the ones around now and a good while ahead. */
const YEARS_BEFORE = 1;
const YEARS_AFTER = 15;

/** Ketu is left out, because searches ask about Rahu for the pair. */
const FACTS = CHARTS.flatMap((chart) =>
  BODIES.filter((body) => body !== "ketu").map((body): SkyFact => ({ kind: "sign", body, chart })),
);

/**
 * Finds every change of sign ahead of time: first in the near years, then in all. Each step is a few milliseconds
 * of work or less, so the caller can answer questions in between.
 */
export function preparing(index: SkyIndex, now: UtcMs) {
  const { range } = index.sky;
  return {
    near: index.prepare(FACTS, yearsAround(now, range)),
    far: index.prepare(FACTS, range),
  };
}

function yearsAround(now: UtcMs, range: Interval): Interval {
  const start = Math.max(range.start, now - YEARS_BEFORE * YEAR_MS);
  const end = Math.min(range.end, now + YEARS_AFTER * YEAR_MS);
  // The clock of a device can be decades off. Then there are no years around now.
  return start < end ? interval(utcMs(start), utcMs(end)) : range;
}
