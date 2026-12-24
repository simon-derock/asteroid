import type { BoardChart, BodyId, SignNumber } from "../../present/contract.ts";

// An invented sky: every planet moves at one steady speed from an invented start, so the numbers
// look alive and the three charts agree with each other. No date it gives is true.

export type Point = BodyId | "lagnam";

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1);

/** Degrees at the invented start, and degrees a day. */
const MOTION: Readonly<Record<Exclude<BodyId, "ketu" | "mercury" | "venus">, [number, number]>> = {
  sun: [256, 0.9856],
  moon: [48, 13.1764],
  mars: [262, 0.524],
  jupiter: [86, 0.0831],
  saturn: [334, 0.0335],
  rahu: [318, -0.05295],
};

export function longitude(point: Point, at: number, east: number): number {
  const days = (at - START) / DAY;
  switch (point) {
    case "ketu":
      return turn(longitude("rahu", at, east) + 180);
    // The two inner planets swing around the Sun and never leave its side.
    case "mercury":
      return turn(longitude("sun", at, east) + 22 * Math.sin((2 * Math.PI * days) / 116));
    case "venus":
      return turn(longitude("sun", at, east) + 46 * Math.sin((2 * Math.PI * days) / 584));
    case "lagnam":
      return turn(longitude("sun", at, east) + (days % 1) * 360 + east - 90);
    default: {
      const [start, speed] = MOTION[point];
      return turn(start + speed * days);
    }
  }
}

function turn(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

export function signIn(chart: BoardChart, degrees: number): SignNumber {
  const sign = Math.floor(degrees / 30);
  const parts = { D1: 1, D9: 9, D10: 10 }[chart];
  const part = Math.floor(((degrees % 30) * parts) / 30);
  // D9 runs on through the zodiac. D10 starts at the sign itself, or at the 9th for even signs.
  const first = chart === "D9" ? sign * 9 : chart === "D10" && sign % 2 === 1 ? sign + 8 : sign;
  return (((first + part) % 12) + 1) as SignNumber;
}
