import { BODIES, type Sky } from "../../ephemeris/sky.ts";
import { LIMBS, type Moment, type MomentSources, momentAt, POINTS } from "../../rules/index.ts";
import { lagnamAt, limbAt, limbStays, signIn } from "../../rules/testing/stand-ins.ts";
import type { Mas } from "../../units/angle.ts";
import { type Interval, interval, type UtcMs, utcMs } from "../../units/instant.ts";
import type { SearchSources } from "../readers.ts";
import { SkyIndex } from "../sky-index.ts";

// Tests only. A sky that runs `pace` times faster has the same arrangements in fewer
// milliseconds, so a test can afford to look at every one of them.

const DAY = 86_400_000;

export function fastSky(sky: Sky, pace: number): Sky {
  const origin = sky.range.start;
  const real = (at: UtcMs): UtcMs => utcMs(origin + at * pace);
  const length = Math.floor((sky.range.end - origin) / pace);
  return {
    range: interval(utcMs(0), utcMs(length)),
    siderealLongitude: (body, at) => sky.siderealLongitude(body, real(at)),
    exactSiderealLongitude: (body, at) => sky.exactSiderealLongitude(body, real(at)),
    orientation: (at) => sky.orientation(real(at)),
  };
}

export interface Sources {
  readonly search: SearchSources;
  readonly moment: MomentSources;
}

/** Sources for one invented place, for the solver and for the evaluator. */
export function sourcesFor(sky: Sky, pace = 1, latitude = 13, east = 80): Sources {
  const day = DAY / pace;
  const lagnam = lagnamAt(sky, latitude, east);
  const index = new SkyIndex(sky, signIn, pace);
  return {
    search: {
      index,
      limbStays: limbStays(sky, day),
      lagnamAt: lagnam,
    },
    moment: { sky, signIn, limbAt: limbAt(sky, day), lagnamAt: lagnam, probe: index.probe },
  };
}

/**
 * Every instant of a range, looked up once. Judging another condition over the same range then
 * costs no new positions.
 */
export function everyMoment(sources: MomentSources, range: Interval): readonly Moment[] {
  const moments: Moment[] = [];
  for (let at: number = range.start; at < range.end; at++) {
    const live = momentAt(sources, at as UtcMs);
    const longitudes = new Map(POINTS.map((point) => [point, live.longitude(point)]));
    const ahead = new Map(BODIES.map((body) => [body, live.aheadOfSun(body)]));
    const backward = new Set(BODIES.filter((body) => live.isBackward(body)));
    const limbs = new Map(LIMBS.map((limb) => [limb, live.limb(limb)]));
    moments.push({
      signIn: sources.signIn,
      longitude: (point) => longitudes.get(point) as Mas,
      aheadOfSun: (body) => ahead.get(body) as Mas,
      isBackward: (body) => backward.has(body),
      limb: (limb) => limbs.get(limb),
    });
  }
  return moments;
}
