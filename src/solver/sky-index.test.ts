import { describe, expect, it } from "vitest";
import { syntheticSky } from "../../tests/support/synthetic-sky.ts";
import { BODIES } from "../ephemeris/sky.ts";
import { CHARTS, factAt, momentAt } from "../rules/index.ts";
import { limbAt, signIn } from "../rules/testing/stand-ins.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { type SkyFact, SkyIndex } from "./sky-index.ts";

const sky = syntheticSky();
const FACTS: readonly SkyFact[] = [
  ...BODIES.flatMap((body) => CHARTS.map((chart) => ({ kind: "sign", body, chart }) as const)),
  ...(["moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const).map(
    (body) => ({ kind: "sunBand", body }) as const,
  ),
  ...(["mercury", "venus", "saturn", "moon"] as const).map(
    (body) => ({ kind: "backward", body }) as const,
  ),
];

describe("SOLVE-004 every edge is the exact crossing", () => {
  it.each(FACTS)("$body $chart $kind changes there and not 1 ms earlier", (fact) => {
    const index = new SkyIndex(sky, signIn);
    const value = (at: number): number =>
      factAt(fact, momentAt({ sky, signIn, limbAt: limbAt(sky) }, at as UtcMs));
    for (const year of [1900, 1987, 2026, 2099]) {
      const { times, values, end } = index.staysAt(fact, Date.UTC(year, 5, 1));
      times.forEach((time, i) => {
        const next = times[i + 1] ?? end;
        expect(value(time)).toBe(values[i]);
        expect(value(Math.floor((time + next) / 2))).toBe(values[i]);
        expect(value(next - 1)).toBe(values[i]);
        if (i > 0) expect(values[i - 1]).not.toBe(values[i]);
      });
    }
  });
});

describe("blocks", () => {
  const sun: SkyFact = { kind: "sign", body: "sun", chart: "D1" };

  it("cover the whole range of the sky without a gap or an overlap", () => {
    const index = new SkyIndex(sky, signIn);
    let at: number = sky.range.start;
    while (at < sky.range.end) {
      const { times, end } = index.staysAt(sun, at);
      expect(times[0]).toBe(at);
      at = end;
    }
    expect(at).toBe(sky.range.end);
  });

  it("are filled once and only when asked for", () => {
    let looks = 0;
    const counted = {
      ...sky,
      exactSiderealLongitude: (...[body, at]: Parameters<typeof sky.exactSiderealLongitude>) => {
        looks += 1;
        return sky.exactSiderealLongitude(body, at);
      },
    };
    const index = new SkyIndex(counted, signIn);
    expect(looks).toBe(0);
    const stays = index.staysAt(sun, Date.UTC(2026, 5, 1));
    const first = looks;
    expect(first).toBeGreaterThan(0);
    expect(index.staysAt(sun, Date.UTC(2026, 5, 1) + 1)).toBe(stays);
    expect(looks).toBe(first);
  });

  it("EPH-005 refuse an instant outside the sky", () => {
    const index = new SkyIndex(sky, signIn);
    expect(() => index.staysAt(sun, sky.range.start - 1)).toThrow(RangeError);
    expect(() => index.staysAt(sun, sky.range.end)).toThrow(RangeError);
    expect(index.staysAt(sun, utcMs(sky.range.end - 1)).end).toBe(sky.range.end);
  });
});
