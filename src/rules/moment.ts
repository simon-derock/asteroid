import type { Body, Sky } from "../ephemeris/sky.ts";
import { arcFrom, FULL_CIRCLE_MAS, type Mas, type Sign, wrapMas } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import type { Chart, Limb, Point } from "./condition.ts";
import { type Fact, sunBandOf } from "./facts.ts";
import type { Owner } from "./owner.ts";

/** The sign a longitude falls in, in a divisional chart. Built by `src/chart`. */
export type SignIn = (chart: Chart, longitude: Mas) => Sign;

/** Everything a condition may ask about one instant. */
export interface Moment {
  longitude(point: Point): Mas;
  /** How far the body is ahead of the Sun, subtracted before rounding to whole mas. */
  aheadOfSun(body: Body): Mas;
  isBackward(body: Body): boolean;
  signIn: SignIn;
  /** Undefined where the limb has no value, such as a weekday without a sunrise. */
  limb(limb: Limb): number | undefined;
  /** What is known of the owner's birth. */
  readonly owner: Owner;
  /** 1 to 8 while the Sun is up, otherwise undefined. */
  dayPart(): number | undefined;
  /** Undefined where the Sun does not rise. */
  tamilDate(): MonthDay | undefined;
}

/** A Tamil date: month 1 is Chithirai. */
export interface MonthDay {
  readonly month: number;
  readonly day: number;
}

/** Where the values come from. The last two are already bound to a place. */
export interface MomentSources {
  readonly sky: Sky;
  readonly signIn: SignIn;
  /** The value of a limb, numbered as in `LIMB_VALUES`. */
  readonly limbAt: (limb: Limb, at: UtcMs) => number | undefined;
  /** Left out while no place is chosen. */
  readonly lagnamAt?: (at: UtcMs) => Mas;
  readonly dayPartAt?: (at: UtcMs) => number | undefined;
  readonly tamilDateAt?: (at: UtcMs) => MonthDay | undefined;
  readonly owner?: Owner;
  /** See `driftAt`. Only tests that speed the sky up change it. */
  readonly probe?: number;
}

/** Ten minutes: far above rounding, and short enough to place a turn within 0.1 s. */
export const PROBE = 600_000;

/**
 * How far a body moves from `probe` before an instant to `probe` after it, the shorter way round.
 * Below 0 it moves backward. The evaluator and the solver both decide with this.
 */
export function driftAt(sky: Sky, body: Body, at: number, probe = PROBE): number {
  const before = Math.max(at - probe, sky.range.start) as UtcMs;
  const after = Math.min(at + probe, sky.range.end - 1) as UtcMs;
  const moved = sky.exactSiderealLongitude(body, after) - sky.exactSiderealLongitude(body, before);
  return moved - FULL_CIRCLE_MAS * Math.round(moved / FULL_CIRCLE_MAS);
}

export function momentAt(sources: MomentSources, at: UtcMs): Moment {
  const { sky, signIn, limbAt, lagnamAt, probe, owner = {} } = sources;
  return {
    signIn,
    longitude: (point) => {
      if (point !== "lagnam") return sky.siderealLongitude(point, at);
      if (lagnamAt === undefined) throw new Error("the Lagnam needs a place");
      return lagnamAt(at);
    },
    aheadOfSun: (body) =>
      wrapMas(sky.exactSiderealLongitude(body, at) - sky.exactSiderealLongitude("sun", at)),
    isBackward: (body) => driftAt(sky, body, at, probe) < 0,
    limb: (limb) => limbAt(limb, at),
    owner,
    dayPart: () => atPlace(sources.dayPartAt, "the part of the day")(at),
    tamilDate: () => atPlace(sources.tamilDateAt, "the Tamil date")(at),
  };
}

function atPlace<T>(find: T | undefined, what: string): T {
  if (find === undefined) throw new Error(`${what} needs a place`);
  return find;
}

/** An invented sky, for a rule's examples and for tests. It may leave things out. */
export interface Arrangement {
  readonly longitudes: Readonly<Partial<Record<Point, Mas>>>;
  readonly limbs?: Readonly<Partial<Record<Limb, number>>>;
  /** The bodies that move backward. The rest move forward. */
  readonly backward?: readonly Body[];
  readonly owner?: Owner;
  /** 1 to 8, or 0 between sunset and sunrise. */
  readonly dayPart?: number;
  readonly tamilDate?: MonthDay;
}

/** Throws when asked for something the arrangement leaves out. */
export function momentOf(arrangement: Arrangement, signIn: SignIn): Moment {
  const longitude = (point: Point): Mas => given(arrangement.longitudes[point], point);
  return {
    signIn,
    longitude,
    aheadOfSun: (body) => arcFrom(longitude("sun"), longitude(body)),
    isBackward: (body) => arrangement.backward?.includes(body) ?? false,
    limb: (limb) => given(arrangement.limbs?.[limb], limb),
    owner: arrangement.owner ?? {},
    dayPart: () => given(arrangement.dayPart, "dayPart"),
    tamilDate: () => given(arrangement.tamilDate, "tamilDate"),
  };
}

function given<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`no value for ${what}`);
  return value;
}

/** Counts nakshatras forward. The first one is 1. */
export function starsFrom(from: number, to: number): number {
  return ((to - from + 27) % 27) + 1;
}

/** 0 stands for "no value". No condition accepts it. */
export function factAt(fact: Fact, moment: Moment): number {
  switch (fact.kind) {
    case "sign":
      return moment.signIn(fact.chart, moment.longitude(fact.body));
    case "sunBand":
      return sunBandOf(fact.body, moment.aheadOfSun(fact.body));
    case "backward":
      return moment.isBackward(fact.body) ? 1 : 0;
    case "limb":
      return moment.limb(fact.limb) ?? 0;
    case "birthMoon":
      return given(moment.owner.moonSign, "the owner's moonSign");
    case "starCount": {
      const from = given(moment.owner.nakshatra, "the owner's nakshatra");
      return starsFrom(from, moment.limb("nakshatra") ?? 0);
    }
    case "dayPart":
      return moment.dayPart() ?? 0;
    case "tamilDay": {
      const date = moment.tamilDate();
      return date?.month === fact.month ? date.day : 0;
    }
  }
}
