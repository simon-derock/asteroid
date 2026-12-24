import { BODIES, type Body, type Sky } from "../ephemeris/sky.ts";
import {
  type House,
  houseFrom,
  type Mas,
  type Nakshatra,
  nakshatraOf,
  type Pada,
  padaOf,
  SIGN_MAS,
  type Sign,
  signOf,
  wrapMas,
} from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import type { Place } from "../units/place.ts";
import { lagnamAt } from "./lagnam.ts";
import { lagnamStay, type Stay } from "./stay.ts";
import { type Varga, vargaSign } from "./varga.ts";

export interface Placement {
  readonly longitude: Mas;
  readonly sign: Sign;
  /** How far into the sign, from 0 up to but not including 30°. */
  readonly intoSign: Mas;
  readonly nakshatra: Nakshatra;
  readonly pada: Pada;
}

/** A house needs a Lagnam, so there are none inside the polar circles. */
export interface Housed {
  /** `house.wholeSign.v1`. */
  readonly house: House;
}

type ForEachBody<T> = Readonly<Record<Body, T>>;

export type Chart =
  | {
      readonly kind: "rising";
      readonly lagnam: Placement & Housed;
      readonly bodies: ForEachBody<Placement & Housed>;
    }
  | { readonly kind: "polar"; readonly bodies: ForEachBody<Placement> };

/** `lagnam` carries its times, so no view can show a D60 Lagnam without them (VARGA-003). */
export type DivisionalChart =
  | {
      readonly kind: "rising";
      readonly varga: Varga;
      readonly lagnam: Stay;
      readonly bodies: ForEachBody<{ readonly sign: Sign } & Housed>;
    }
  | {
      readonly kind: "polar";
      readonly varga: Varga;
      readonly bodies: ForEachBody<{ readonly sign: Sign }>;
    };

/** The chart for a place and an instant (CHART-003). */
export function chartAt(sky: Sky, place: Place, at: UtcMs): Chart {
  const bodies = forEachBody((body) => placementOf(sky.siderealLongitude(body, at)));
  const lagnam = lagnamAt(sky, place, at);
  if (lagnam.kind === "polar") return { kind: "polar", bodies };
  const rising = placementOf(lagnam.longitude);
  const housed = (placement: Placement) => ({
    ...placement,
    house: houseFrom(rising.sign, placement.sign),
  });
  return {
    kind: "rising",
    lagnam: housed(rising),
    bodies: forEachBody((body) => housed(bodies[body])),
  };
}

/** One of the 16 divisional charts for a place and an instant (VARGA-001). */
export function divisionalChartAt(
  sky: Sky,
  place: Place,
  varga: Varga,
  at: UtcMs,
): DivisionalChart {
  const signIn = (body: Body) => vargaSign(varga, sky.siderealLongitude(body, at));
  const rising = lagnamStay(sky, place, varga, at);
  if (rising.kind === "polar") {
    return { kind: "polar", varga, bodies: forEachBody((body) => ({ sign: signIn(body) })) };
  }
  const lagnam = rising.stay;
  const bodies = forEachBody((body) => {
    const sign = signIn(body);
    return { sign, house: houseFrom(lagnam.sign, sign) };
  });
  return { kind: "rising", varga, lagnam, bodies };
}

function placementOf(longitude: Mas): Placement {
  return {
    longitude,
    sign: signOf(longitude),
    intoSign: wrapMas(longitude % SIGN_MAS),
    nakshatra: nakshatraOf(longitude),
    pada: padaOf(longitude),
  };
}

function forEachBody<T>(of: (body: Body) => T): ForEachBody<T> {
  return Object.fromEntries(BODIES.map((body) => [body, of(body)])) as Record<Body, T>;
}
