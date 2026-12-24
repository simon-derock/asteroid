import {
  type Mas,
  NAKSHATRA_MAS,
  type Nakshatra,
  nakshatraOf,
  PADA_MAS,
  type Pada,
  type Sign,
  signOf,
} from "../units/angle.ts";

/** What is known of the Moon at the owner's birth. Each part may be missing. */
export interface Owner {
  readonly nakshatra?: Nakshatra;
  readonly moonSign?: Sign;
}

export function ownerFromMoon(longitude: Mas): Owner {
  return { nakshatra: nakshatraOf(longitude), moonSign: signOf(longitude) };
}

/** Many nakshatras lie in two signs. Without the pada, the sign is then left out, not guessed. */
export function ownerFromNakshatra(nakshatra: Nakshatra, pada?: Pada): Owner {
  const signs = [1, 2, 3, 4]
    .filter((one) => pada === undefined || one === pada)
    .map((one) => signOf(((nakshatra - 1) * NAKSHATRA_MAS + (one - 1) * PADA_MAS) as Mas));
  const [first] = signs;
  const certain = first !== undefined && signs.every((sign) => sign === first);
  return certain ? { nakshatra, moonSign: first } : { nakshatra };
}
