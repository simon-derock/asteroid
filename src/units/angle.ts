// Angles that decide a boundary are whole milliarcseconds (NUM-001).
// Whole numbers make every sign and nakshatra border exact.

declare const unit: unique symbol;
export type Brand<T, Name extends string> = T & { readonly [unit]: Name };

/** Whole milliarcseconds, from 0 up to but not including a full circle. */
export type Mas = Brand<number, "Mas">;
/** 1 is Mesham and 12 is Meenam. */
export type Sign = Brand<number, "Sign">;
/** 1 to 12, counted from the reference sign. */
export type House = Brand<number, "House">;
/** 1 is Ashwini and 27 is Revathi. */
export type Nakshatra = Brand<number, "Nakshatra">;
/** 1 to 4. */
export type Pada = Brand<number, "Pada">;

export const DEGREE_MAS = 3_600_000;
export const FULL_CIRCLE_MAS = 1_296_000_000;
export const SIGN_MAS = 108_000_000;
export const NAKSHATRA_MAS = 48_000_000;
export const PADA_MAS = 12_000_000;

/** Wraps any finite angle into one turn. This is the only 360° wrap-around in the code. */
export function wrapMas(value: number): Mas {
  if (!Number.isFinite(value)) throw new RangeError(`not an angle: ${value}`);
  const rest = Math.floor(value) % FULL_CIRCLE_MAS;
  return (rest < 0 ? rest + FULL_CIRCLE_MAS : rest) as Mas;
}

/** How far `to` is ahead of `from`, going forward through the signs. */
export function arcFrom(from: Mas, to: Mas): Mas {
  return wrapMas(to - from);
}

export function signOf(longitude: Mas): Sign {
  return (Math.floor(longitude / SIGN_MAS) + 1) as Sign;
}

export function nakshatraOf(longitude: Mas): Nakshatra {
  return (Math.floor(longitude / NAKSHATRA_MAS) + 1) as Nakshatra;
}

export function padaOf(longitude: Mas): Pada {
  return (Math.floor((longitude % NAKSHATRA_MAS) / PADA_MAS) + 1) as Pada;
}

export function sign(value: number): Sign {
  return whole(value, 12, "sign") as Sign;
}

export function house(value: number): House {
  return whole(value, 12, "house") as House;
}

/** The whole-sign house of `target` when `reference` is house 1. */
export function houseFrom(reference: Sign, target: Sign): House {
  return (((target - reference + 12) % 12) + 1) as House;
}

function whole(value: number, last: number, name: string): number {
  if (!Number.isInteger(value) || value < 1 || value > last) {
    throw new RangeError(`not a ${name}: ${value}`);
  }
  return value;
}
