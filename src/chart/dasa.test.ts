import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Body, Sky } from "../ephemeris/sky.ts";
import { FULL_CIRCLE_MAS, NAKSHATRA_MAS, wrapMas } from "../units/angle.ts";
import { interval, type UtcMs, utcMs } from "../units/instant.ts";
import { currentPeriods, type DasaPeriod, dasas, subPeriods, vimshottari } from "./dasa.ts";

const YEAR = 365.25 * 86_400_000;
const BIRTH = utcMs(Date.UTC(1990, 0, 1, 3, 30));

// The usual table of lords and years, typed here on its own.
const LORDS: readonly Body[] = "ketu venus sun moon mars rahu jupiter saturn mercury".split(
  " ",
) as Body[];
const YEARS: Readonly<Partial<Record<Body, number>>> = {
  ketu: 7,
  venus: 20,
  sun: 6,
  moon: 10,
  mars: 7,
  rahu: 18,
  jupiter: 16,
  saturn: 19,
  mercury: 17,
};
const yearsOf = (lord: Body | undefined): number => (lord && YEARS[lord]) || Number.NaN;

/** A sky that holds the Moon still. Nothing else is asked of it. */
function moonAt(exact: number): Sky {
  return {
    range: interval(utcMs(-1e13), utcMs(1e13)),
    exactSiderealLongitude: () => exact,
    siderealLongitude: () => wrapMas(exact),
    orientation: () => {
      throw new Error("not needed");
    },
  };
}

const own = (period: DasaPeriod | undefined): Body | undefined => period?.lords.at(-1);
const length = ({ span }: DasaPeriod): number => span.end - span.start;

function currentLords(cycle: ReturnType<typeof vimshottari>, at: UtcMs): readonly Body[] {
  const current = currentPeriods(cycle, at);
  return current.kind === "running" ? (current.periods.at(-1)?.lords ?? []) : [];
}

const anyMoon = fc.double({ min: 0, max: FULL_CIRCLE_MAS, maxExcluded: true, noNaN: true });
const anyYear = fc.constantFrom(360, 365.2425, 365.25);

describe("CHART-005 Vimshottari periods", () => {
  it("gives every nakshatra its lord, three times around", () => {
    for (let n = 0; n < 27; n++) {
      for (const moon of [n * NAKSHATRA_MAS, (n + 1) * NAKSHATRA_MAS - 1]) {
        expect(own(dasas(vimshottari(moonAt(moon), BIRTH))[0])).toBe(LORDS[n % 9]);
      }
    }
  });

  it("starts a full dasa when the Moon is exactly at the start of a nakshatra", () => {
    const list = dasas(vimshottari(moonAt(0), BIRTH));
    expect(list.map(own)).toEqual(LORDS);
    expect(list.map((dasa) => length(dasa) / YEAR)).toEqual([7, 20, 6, 10, 7, 18, 16, 19, 17]);
    expect(list[0]?.span.start).toBe(BIRTH);
  });

  it("leaves half of the first dasa when the Moon is half way through its nakshatra", () => {
    // Middle of Bharani, ruled by Venus for 20 years.
    const [first, second] = dasas(vimshottari(moonAt(1.5 * NAKSHATRA_MAS), BIRTH));
    expect(first).toMatchObject({ level: "dasa", lords: ["venus"] });
    expect(first?.span).toEqual({ start: BIRTH - 10 * YEAR, end: BIRTH + 10 * YEAR });
    expect(own(second)).toBe("sun");
  });

  it("uses the Moon before rounding, because 1 mas is worth 13 seconds in a Venus dasa", () => {
    const end = (moon: number): number =>
      dasas(vimshottari(moonAt(moon), BIRTH))[0]?.span.end ?? Number.NaN;
    expect(end(1.5 * NAKSHATRA_MAS) - end(1.5 * NAKSHATRA_MAS + 0.5)).toBeCloseTo(6574.5, -1);
  });

  it("NUM-002 begins a period at the first whole millisecond on or after its border", () => {
    // 1 mas into Ashwini is 7 years / 48,000,000 = 4,602.15 ms into the Ketu dasa.
    const [ketu] = dasas(vimshottari(moonAt(1), BIRTH));
    expect(ketu?.span).toEqual({ start: BIRTH - 4602, end: BIRTH + 7 * YEAR - 4602 });
  });

  it("fills every period with nine parts, without a gap or an overlap, at all four levels", async () => {
    await fc.assert(
      fc.property(
        anyMoon,
        anyYear,
        fc.array(fc.nat(8), { minLength: 3, maxLength: 3 }),
        (moon, year, path) => {
          const cycle = vimshottari(moonAt(moon), BIRTH, year);
          const all = dasas(cycle);
          expect((all[8]?.span.end ?? 0) - (all[0]?.span.start ?? 0)).toBeCloseTo(
            120 * year * 864e5,
            -1,
          );
          let level = all;
          for (const choice of path) {
            const parent = level[choice];
            if (!parent) throw new Error("nine periods were expected");
            level = subPeriods(cycle, parent);
            expect(level).toHaveLength(9);
            expect(level[0]?.span.start).toBe(parent.span.start);
            expect(level[8]?.span.end).toBe(parent.span.end);
            level.forEach((part, i) => {
              if (i > 0) expect(part.span.start).toBe(level[i - 1]?.span.end);
              expect(part.span.end).toBeGreaterThan(part.span.start);
              // The first part belongs to the parent's own lord.
              expect(own(part)).toBe(LORDS[(LORDS.indexOf(own(parent) as Body) + i) % 9]);
              expect(part.lords.slice(0, -1)).toEqual(parent.lords);
            });
          }
        },
      ),
    );
  });

  it("agrees with exact fractions to the millisecond, down to sookshmam", async () => {
    await fc.assert(
      fc.property(
        fc.nat(FULL_CIRCLE_MAS - 1),
        fc.nat(8),
        fc.nat(8),
        fc.nat(8),
        fc.nat(8),
        (moon, a, b, c, d) => {
          const cycle = vimshottari(moonAt(moon), BIRTH);
          const path = [a, b, c, d];
          // Fractions of a year over 120³ × 48,000,000, in whole numbers.
          let first = Math.floor(moon / NAKSHATRA_MAS) % 9;
          let size = 120n ** 3n * BigInt(NAKSHATRA_MAS);
          let start = -BigInt(moon % NAKSHATRA_MAS) * 120n ** 3n * BigInt(yearsOf(LORDS[first]));
          let level = dasas(cycle);
          let period: DasaPeriod | undefined;
          path.forEach((choice, depth) => {
            const unit = depth === 0 ? size : size / 120n;
            for (let i = 0; i < choice; i++)
              start += unit * BigInt(yearsOf(LORDS[(first + i) % 9]));
            first = (first + choice) % 9;
            size = unit * BigInt(yearsOf(LORDS[first]));
            period = level[choice];
            if (period && depth < 3) level = subPeriods(cycle, period);
          });
          const expected = Number((start * 31_557_600_000n) / (120n ** 3n * BigInt(NAKSHATRA_MAS)));
          expect(Math.abs((period?.span.start ?? 0) - BIRTH - expected)).toBeLessThanOrEqual(1);
          expect(period?.level).toBe("sookshmam");
        },
      ),
    );
  });

  it("names the four running lords, and changes them exactly at a border", async () => {
    await fc.assert(
      fc.property(anyMoon, anyYear, fc.integer({ min: 0, max: 119 * YEAR }), (moon, year, age) => {
        const cycle = vimshottari(moonAt(moon), BIRTH, year);
        const at = utcMs(BIRTH + age);
        const current = currentPeriods(cycle, at);
        if (current.kind !== "running") throw new Error("a period runs at every age");
        expect(current.periods.map((p) => p.level)).toEqual([
          "dasa",
          "bukthi",
          "antharam",
          "sookshmam",
        ]);
        const last = current.periods[3];
        for (const { span } of current.periods) {
          expect(span.start).toBeLessThanOrEqual(at);
          expect(span.end).toBeGreaterThan(at);
        }
        expect(currentLords(cycle, utcMs(last.span.end - 1))).toEqual(last.lords);
        expect(currentLords(cycle, last.span.end)).not.toEqual(last.lords);
        if (last.span.start > BIRTH) {
          expect(currentLords(cycle, last.span.start)).toEqual(last.lords);
          expect(currentLords(cycle, utcMs(last.span.start - 1))).not.toEqual(last.lords);
        }
      }),
    );
  });

  it("goes round again after the ninth dasa, for people older than the cycle", () => {
    // The first dasa has one year in a hundred left, so the nine dasas end at 100.2 years.
    const cycle = vimshottari(moonAt(1.99 * NAKSHATRA_MAS), BIRTH);
    expect(currentLords(cycle, utcMs(BIRTH + 100 * YEAR))[0]).toBe("ketu");
    expect(currentLords(cycle, utcMs(BIRTH + 101 * YEAR))[0]).toBe("venus");
    expect(currentLords(cycle, utcMs(BIRTH + 121 * YEAR))[0]).toBe("sun");
  });

  it("has no running period before birth, and one from the instant of birth", () => {
    const cycle = vimshottari(moonAt(1.5 * NAKSHATRA_MAS), BIRTH);
    expect(currentPeriods(cycle, utcMs(BIRTH - 1))).toEqual({ kind: "beforeBirth" });
    expect(currentPeriods(cycle, BIRTH).kind).toBe("running");
  });

  it("refuses to divide a sookshmam, or to use a year that is not a length", () => {
    const cycle = vimshottari(moonAt(0), BIRTH);
    const current = currentPeriods(cycle, BIRTH);
    if (current.kind !== "running") throw new Error("a period runs at birth");
    expect(() => subPeriods(cycle, current.periods[3])).toThrow(RangeError);
    for (const year of [0, -365, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => vimshottari(moonAt(0), BIRTH, year)).toThrow(RangeError);
    }
  });
});
