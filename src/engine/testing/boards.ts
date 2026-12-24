import * as fc from "fast-check";
import { chartAt, vargaSign } from "../../chart/index.ts";
import { loadSky } from "../../ephemeris/index.ts";
import type {
  Board,
  Engine,
  PlaceChoice,
  Placement,
  Suggestion,
  WindowView,
} from "../../present/contract.ts";
import { type UtcMs, utcMs } from "../../units/instant.ts";
import { place } from "../../units/place.ts";
import { CHENNAI, KASHGAR, LONDON, NEW_YORK, REAL_DATA, SYDNEY } from "./real-data.ts";

// Tests only. Random boards on the real sky, and a judge that knows nothing of the solver.

const DAY = 86_400_000;
export const BODIES = [
  "lagnam",
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
  "rahu",
] as const satisfies readonly Placement["body"][];
const CHARTS = ["D1", "D9", "D10"] as const;

const { manifest, bytes } = REAL_DATA.ephemeris;
const loaded = await loadSky(manifest, bytes, REAL_DATA.sha256);
if (!loaded.ok) throw new Error(loaded.message);
export const sky = loaded.sky;

type SignOf = (piece: Pick<Placement, "body" | "chart">) => number;

/** The sign of any piece at an instant, by `chartAt`. */
export function signsAt({ latitude, longitude }: PlaceChoice, at: number): SignOf {
  const seen = chartAt(sky, place(latitude, longitude), utcMs(at));
  return ({ body, chart }) => {
    if (body !== "lagnam") return vargaSign(chart, seen.bodies[body].longitude);
    return seen.kind === "rising" ? vargaSign(chart, seen.lagnam.longitude) : Number.NaN;
  };
}

export function fits({ place: where, placements }: Board, at: number): boolean {
  const signOf = signsAt(where, at);
  return placements.every((piece) => piece.wish !== "must" || signOf(piece) === piece.sign);
}

/** What the clocks of a place show, from the browser's own zone rules instead of ours. */
export function clockAt(
  at: number,
  zone: string,
): { readonly date: string; readonly time: string } {
  const [date = "", time = ""] = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    dateStyle: "short",
    timeStyle: "medium",
  })
    .format(at)
    .split(" ");
  return { date, time };
}

const isoDate = (at: number): string => new Date(at).toISOString().slice(0, 10);

export interface Sample {
  readonly board: Board;
  /** A moment at which every piece stands where the board has it. */
  readonly hit: UtcMs;
}

interface Shape {
  readonly days: number;
  readonly pieces: number;
  readonly wishes?: readonly Placement["wish"][];
}

/** Boards that have at least one match: each piece gets the sign it has at one random moment. */
export function anySample({ days, pieces, wishes = ["must"] }: Shape): fc.Arbitrary<Sample> {
  return fc
    .record({
      where: fc.constantFrom(CHENNAI, LONDON, NEW_YORK, SYDNEY, KASHGAR),
      // Offsets after 1970 are whole minutes, and Node knows them as well as we do.
      hit: fc.integer({ min: Date.UTC(1971, 0, 1), max: Date.UTC(2036, 0, 1) }),
      before: fc.integer({ min: 0, max: days }),
      after: fc.integer({ min: 0, max: days }),
      picks: fc.uniqueArray(
        fc.record({
          body: fc.constantFrom(...BODIES),
          chart: fc.constantFrom(...CHARTS),
          wish: fc.constantFrom(...wishes),
        }),
        { minLength: 1, maxLength: pieces, selector: ({ body, chart }) => body + chart },
      ),
    })
    .map(({ where, hit, before, after, picks }) => {
      const signOf = signsAt(where, hit);
      const placements = picks.map(
        (pick): Placement => ({ ...pick, sign: signOf(pick) as Placement["sign"] }),
      );
      const { date } = clockAt(hit, where.zone);
      const noon = Date.parse(`${date}T12:00:00Z`);
      const [from, to] = [isoDate(noon - before * DAY), isoDate(noon + after * DAY)];
      return { hit: utcMs(hit), board: { place: where, from, to, placements } };
    });
}

export interface Outcome {
  readonly windows: readonly WindowView[];
  readonly total: number;
  readonly suggestions: readonly Suggestion[];
}

export async function resultOf(
  engine: Pick<Engine, "search">,
  boards: readonly Board[],
): Promise<Outcome> {
  const windows: WindowView[] = [];
  let done = 0;
  for await (const event of engine.search(boards, new AbortController().signal)) {
    if (event.kind === "window") windows.push(event.window);
    else if (event.kind === "progress") {
      if (event.done < done || event.done > 1) throw new Error("progress went back");
      done = event.done;
    } else return { windows, total: event.total, suggestions: event.suggestions };
  }
  throw new Error("the search did not finish");
}
