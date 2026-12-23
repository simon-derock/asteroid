import type { Sky } from "../ephemeris/sky.ts";
import { type Brand, NAKSHATRA_MAS, type Nakshatra, PADA_MAS, type Pada } from "../units/angle.ts";
import type { Interval, UtcMs } from "../units/instant.ts";
import { type GrowingAngle, partAt, partIndexAt, partsDuring } from "./growing-angle.ts";

/** 1 to 30. 15 is Pournami and 30 is Amavasai. */
export type Tithi = Brand<number, "Tithi">;
/** 1 to 27. */
export type Yoga = Brand<number, "Yoga">;
/** 1 to 60, counted from the new moon. `karanaNameOf` gives its name. */
export type Karana = Brand<number, "Karana">;

/** The limbs that the Sun and Moon decide. The fifth, vaaram, comes from the Tamil day. */
export const LIMB_KINDS = ["tithi", "nakshatra", "yoga", "karana"] as const;
export type LimbKind = (typeof LIMB_KINDS)[number];

interface LimbNumbers {
  readonly tithi: Tithi;
  readonly nakshatra: Nakshatra;
  readonly yoga: Yoga;
  readonly karana: Karana;
}

/** One limb with the time it holds. */
export interface Limb<K extends LimbKind = LimbKind> extends Interval {
  readonly limb: K;
  readonly number: LimbNumbers[K];
}

/** A quarter of a nakshatra with the time it holds. */
export interface PadaSpan extends Interval {
  readonly nakshatra: Nakshatra;
  readonly pada: Pada;
}

const TITHI_MAS = 43_200_000;
const KARANA_MAS = 21_600_000;

const sun = (sky: Sky, at: UtcMs) => sky.exactSiderealLongitude("sun", at);
const moon = (sky: Sky, at: UtcMs) => sky.exactSiderealLongitude("moon", at);
const moonMinusSun = (sky: Sky, at: UtcMs) => moon(sky, at) - sun(sky, at);
const moonPlusSun = (sky: Sky, at: UtcMs) => moon(sky, at) + sun(sky, at);

// Speed limits in degrees a day. Measured with DE440s every 6 hours from 1900 to 2100: the Moon
// 11.760 to 15.395, Moon − Sun 10.740 to 14.391, Moon + Sun 12.722 to 16.413. Rounded outwards.
const MOON_SPEED = { slowest: 11, fastest: 16 };
const MOON_MINUS_SUN_SPEED = { slowest: 10, fastest: 15 };
const MOON_PLUS_SUN_SPEED = { slowest: 12, fastest: 17 };

export const LIMB_ANGLES: Readonly<Record<LimbKind, GrowingAngle>> = {
  tithi: { exactAt: moonMinusSun, partMas: TITHI_MAS, ...MOON_MINUS_SUN_SPEED },
  nakshatra: { exactAt: moon, partMas: NAKSHATRA_MAS, ...MOON_SPEED },
  yoga: { exactAt: moonPlusSun, partMas: NAKSHATRA_MAS, ...MOON_PLUS_SUN_SPEED },
  karana: { exactAt: moonMinusSun, partMas: KARANA_MAS, ...MOON_MINUS_SUN_SPEED },
};
const PADA_ANGLE: GrowingAngle = { exactAt: moon, partMas: PADA_MAS, ...MOON_SPEED };

/** The limb that holds at an instant, with its exact start and end. */
export function limbAt<K extends LimbKind>(sky: Sky, limb: K, at: UtcMs): Limb<K> {
  const { index, start, end } = partAt(sky, LIMB_ANGLES[limb], at);
  return { limb, number: (index + 1) as LimbNumbers[K], start, end };
}

/** Every limb of one kind that holds during an interval, in order and at its full length. */
export function limbsDuring<K extends LimbKind>(sky: Sky, limb: K, during: Interval): Limb<K>[] {
  return partsDuring(sky, LIMB_ANGLES[limb], during).map(({ index, start, end }) => ({
    limb,
    number: (index + 1) as LimbNumbers[K],
    start,
    end,
  }));
}

/** Only the number of the limb, without searching for its start and end. */
export function limbNumberAt<K extends LimbKind>(sky: Sky, limb: K, at: UtcMs): LimbNumbers[K] {
  return (partIndexAt(sky, LIMB_ANGLES[limb], at) + 1) as LimbNumbers[K];
}

export function padaAt(sky: Sky, at: UtcMs): PadaSpan {
  const { index, start, end } = partAt(sky, PADA_ANGLE, at);
  return {
    nakshatra: (Math.floor(index / 4) + 1) as Nakshatra,
    pada: ((index % 4) + 1) as Pada,
    start,
    end,
  };
}

const MOVING_KARANAS = [
  "bava",
  "balava",
  "kaulava",
  "taitila",
  "garaja",
  "vanija",
  "vishti",
] as const;

/** Tags for lookup. The names people read are in the glossary. */
export type KaranaName =
  (typeof MOVING_KARANAS)[number] | "kimstughna" | "shakuni" | "chatushpada" | "naga";

/** Source: SPEC.md, PAN-005. */
export function karanaNameOf(karana: Karana): KaranaName {
  switch (karana as number) {
    case 1:
      return "kimstughna";
    case 58:
      return "shakuni";
    case 59:
      return "chatushpada";
    case 60:
      return "naga";
    default: {
      const name = MOVING_KARANAS[(karana - 2) % MOVING_KARANAS.length];
      if (name === undefined) throw new RangeError(`not a karana: ${karana}`);
      return name;
    }
  }
}
