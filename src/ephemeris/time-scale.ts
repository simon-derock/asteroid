import type { Brand } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";

// Two clocks matter here. The Earth's rotation, UT1, turns the sky, and it speeds up and slows
// down. Terrestrial Time, TT, runs evenly and drives the planets. TT = UT1 + Delta T (deltaT.v1).
//
// UTC is taken as UT1 (TIME-004), so one clock time serves both. The other way, adding up leap
// seconds, is exact from 1972 until today, but there were none before and nobody knows how many
// will follow. The price is the gap between UTC and UT1: at most 0.9 s while leap seconds are in
// use, or 0.5 arcseconds of the Moon. Delta T is measured up to now and a forecast after that:
// 69 s in 2026, and 96 s at the end of 2099 if the forecast holds.

/** Terrestrial Time in milliseconds, counted like `UtcMs`. */
export type TtMs = Brand<number, "TtMs">;
/** Centuries of 36,525 days of Terrestrial Time since J2000.0. */
export type Centuries = Brand<number, "Centuries">;

/** 2000-01-01 at 12:00, Julian date 2451545.0. */
export const J2000_MS = Date.UTC(2000, 0, 1, 12);
export const DAY_MS = 86_400_000;
const CENTURY_MS = 36_525 * DAY_MS;

export function terrestrialTime(ut1: UtcMs, deltaTMs: number): TtMs {
  return (ut1 + deltaTMs) as TtMs;
}

export function centuriesSinceJ2000(at: TtMs): Centuries {
  return ((at - J2000_MS) / CENTURY_MS) as Centuries;
}
