import type { Body, Sky } from "../ephemeris/sky.ts";
import { arcFrom, type Mas, type Sign, wrapMas } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import type { Chart, Limb, Point } from "./condition.ts";
import { type Fact, isClearOfSun } from "./facts.ts";

/** The sign a longitude falls in, in a divisional chart. Built by `src/chart`. */
export type SignIn = (chart: Chart, longitude: Mas) => Sign;

/** Everything a condition may ask about one instant. */
export interface Moment {
  longitude(point: Point): Mas;
  /** How far the body is ahead of the Sun, subtracted before rounding to whole mas. */
  aheadOfSun(body: Body): Mas;
  signIn: SignIn;
  /** Undefined where the limb has no value, such as a weekday without a sunrise. */
  limb(limb: Limb): number | undefined;
}

/** Where the values come from. The last two are already bound to a place. */
export interface MomentSources {
  readonly sky: Sky;
  readonly signIn: SignIn;
  /** The value of a limb, numbered as in `LIMB_VALUES`. */
  readonly limbAt: (limb: Limb, at: UtcMs) => number | undefined;
  /** Left out while no place is chosen. */
  readonly lagnamAt?: (at: UtcMs) => Mas;
}

export function momentAt(sources: MomentSources, at: UtcMs): Moment {
  const { sky, signIn, limbAt, lagnamAt } = sources;
  return {
    signIn,
    longitude: (point) => {
      if (point !== "lagnam") return sky.siderealLongitude(point, at);
      if (lagnamAt === undefined) throw new Error("the Lagnam needs a place");
      return lagnamAt(at);
    },
    aheadOfSun: (body) =>
      wrapMas(sky.exactSiderealLongitude(body, at) - sky.exactSiderealLongitude("sun", at)),
    limb: (limb) => limbAt(limb, at),
  };
}

/** An invented sky, for a rule's examples and for tests. It may leave things out. */
export interface Arrangement {
  readonly longitudes: Readonly<Partial<Record<Point, Mas>>>;
  readonly limbs?: Readonly<Partial<Record<Limb, number>>>;
}

/** Throws when asked for something the arrangement leaves out. */
export function momentOf(arrangement: Arrangement, signIn: SignIn): Moment {
  const longitude = (point: Point): Mas => given(arrangement.longitudes[point], point);
  return {
    signIn,
    longitude,
    aheadOfSun: (body) => arcFrom(longitude("sun"), longitude(body)),
    limb: (limb) => given(arrangement.limbs?.[limb], limb),
  };
}

function given<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`the arrangement gives no value for ${what}`);
  return value;
}

/** 0 stands for "no value". No condition accepts it. */
export function factAt(fact: Fact, moment: Moment): number {
  switch (fact.kind) {
    case "sign":
      return moment.signIn(fact.chart, moment.longitude(fact.body));
    case "clearOfSun":
      return isClearOfSun(fact.body, moment.aheadOfSun(fact.body)) ? 1 : 0;
    case "limb":
      return moment.limb(fact.limb) ?? 0;
  }
}
