import type { Brand } from "./angle.ts";

/** Degrees, positive to the north or east. */
export type GeoDegrees = Brand<number, "GeoDegrees">;

/** A point at sea level. Sunrise and the Lagnam both depend on it. */
export interface Place {
  readonly latitude: GeoDegrees;
  readonly longitude: GeoDegrees;
}

export function place(latitude: number, longitude: number): Place {
  if (!(Math.abs(latitude) <= 90)) throw new RangeError(`not a latitude: ${latitude}`);
  if (!(Math.abs(longitude) <= 180)) throw new RangeError(`not a longitude: ${longitude}`);
  return { latitude: latitude as GeoDegrees, longitude: longitude as GeoDegrees };
}
