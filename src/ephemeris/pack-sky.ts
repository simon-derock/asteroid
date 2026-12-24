import { FULL_CIRCLE_MAS, type Mas, wrapMas } from "../units/angle.ts";
import type { UtcMs } from "../units/instant.ts";
import { wrapExact } from "./angles.ts";
import { dailyNutation } from "./daily-nutation.ts";
import { deflectionInLongitude } from "./deflection.ts";
import { meanNode } from "./mean-node.ts";
import type { Nutation } from "./nutation.ts";
import { type Pack, readPack, type Sha256 } from "./pack.ts";
import { meanAyanamsa, meanObliquity } from "./precession.ts";
import { valueAt } from "./series.ts";
import { greenwichSiderealTime } from "./sidereal-time.ts";
import type { Body, EarthOrientation, Sky } from "./sky.ts";
import { type Centuries, centuriesSinceJ2000, type TtMs, terrestrialTime } from "./time-scale.ts";

export type SkyResult =
  | { readonly ok: true; readonly sky: Sky; readonly packVersion: string }
  | { readonly ok: false; readonly reason: "manifest" | "hash"; readonly message: string };

/**
 * Builds the sky from `data/ephemeris/manifest.json` and the file it names.
 * Reading them, and hashing the file, is up to the caller.
 */
export async function loadSky(
  manifest: unknown,
  bytes: Uint8Array,
  sha256: Sha256,
): Promise<SkyResult> {
  const result = await readPack(manifest, bytes, sha256);
  if (!result.ok) return result;
  return { ok: true, sky: skyFromPack(result.pack), packVersion: result.pack.version };
}

export function skyFromPack(pack: Pack): Sky {
  const { range, epochMs, series } = pack;
  const readNutation = dailyNutation(range);
  const nutation: Nutation = { longitude: 0, obliquity: 0 };

  function terrestrial(at: UtcMs): TtMs {
    if (!(at >= range.start && at < range.end)) {
      throw new RangeError(`outside the planet data: ${at}`);
    }
    return terrestrialTime(at, valueAt(series.deltaT, at - epochMs));
  }

  /** From the mean equinox of date, in milliarcseconds, not wrapped. */
  function meanLongitude(body: Body, tt: TtMs, t: Centuries): number {
    switch (body) {
      case "sun":
      case "moon":
        return valueAt(series[body], tt - epochMs);
      case "rahu":
        return meanNode(t);
      case "ketu":
        return meanNode(t) + FULL_CIRCLE_MAS / 2;
      default: {
        const planet = valueAt(series[body], tt - epochMs);
        const sun = valueAt(series.sun, tt - epochMs);
        return planet + deflectionInLongitude(body, planet, sun, t);
      }
    }
  }

  function exactSiderealLongitude(body: Body, at: UtcMs): number {
    const tt = terrestrial(at);
    const t = centuriesSinceJ2000(tt);
    return wrapExact(meanLongitude(body, tt, t) - meanAyanamsa(t));
  }

  function orientation(at: UtcMs): EarthOrientation {
    const tt = terrestrial(at);
    const t = centuriesSinceJ2000(tt);
    readNutation(tt, nutation);
    const trueObliquity = meanObliquity(t) + nutation.obliquity;
    return {
      ayanamsa: wrapMas(meanAyanamsa(t)),
      trueObliquity: wrapMas(trueObliquity),
      nutationInLongitude: nutation.longitude,
      greenwichSiderealTime: wrapMas(
        greenwichSiderealTime(at, t, nutation.longitude, trueObliquity),
      ),
    };
  }

  return {
    range,
    exactSiderealLongitude,
    // The exact value is below a full circle, so rounding down is all that is left to do.
    siderealLongitude: (body, at) => Math.floor(exactSiderealLongitude(body, at)) as Mas,
    orientation,
  };
}
