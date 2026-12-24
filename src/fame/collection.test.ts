import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { vargaSign } from "../chart/index.ts";
import { loadSky, type Sky } from "../ephemeris/index.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { type Arrangement, matchBoard, matchChart, type SharedFeature } from "./match.ts";
import { readPeople, SLOTS, type Slot } from "./people.ts";

const people = readPeople(JSON.parse(readFileSync("data/people/people.json", "utf8")));
const sky = await realSky();
const EVERYONE = { language: "ta", limit: Number.POSITIVE_INFINITY } as const;

async function realSky(): Promise<Sky> {
  const manifest = JSON.parse(readFileSync("data/ephemeris/manifest.json", "utf8"));
  const bytes = new Uint8Array(readFileSync(`data/ephemeris/${manifest.file}`));
  const result = await loadSky(manifest, bytes, async (data) =>
    createHash("sha256").update(data).digest("hex"),
  );
  if (!result.ok) throw new Error(result.message);
  return result.sky;
}

function signAt({ chart, body }: Slot, at: UtcMs): number {
  return vargaSign(chart, sky.siderealLongitude(body, at));
}

function chartAt(at: UtcMs): Arrangement {
  const signs = (chart: string) =>
    Object.fromEntries(
      SLOTS.filter((slot) => slot.chart === chart).map((slot) => [slot.body, signAt(slot, at)]),
    );
  return { D1: signs("D1"), D9: signs("D9") };
}

/** What a feature says, one placement at a time. */
function claims(shared: SharedFeature): [slot: Slot, sign: number][] {
  switch (shared.kind) {
    case "inSign":
      return shared.bodies.map((body) => [{ chart: shared.chart, body } as Slot, shared.sign]);
    case "inBothCharts":
      return (["D1", "D9"] as const).map((chart) => [
        { chart, body: shared.body } as Slot,
        shared.sign,
      ]);
    case "placements":
      return shared.placements.map((placement) => [placement, placement.sign]);
  }
}

/** Noon in UTC falls on the day of birth in every zone, wherever the birthplace is. */
const noonOnBirthDay = (born: string): UtcMs => utcMs(Date.parse(`${born}T12:00:00Z`));

const birth = fc
  .integer({ min: Date.UTC(1940, 0, 1), max: Date.UTC(2026, 0, 1) })
  .map((at) => utcMs(at));

// The builder found these signs with another program and other planet data (tools/people).
describe("the collection in data/people, with the planets of the app", () => {
  it("FAME-003 agrees on every sign of everyone born since 1900", () => {
    let checked = 0;
    people.list.forEach(({ id, born }, row) => {
      if (born < "1900") return;
      SLOTS.forEach((slot, index) => {
        const told = people.signs[row * SLOTS.length + index];
        if (!told) return;
        expect(signAt(slot, noonOnBirthDay(born)), `${id} ${slot.chart} ${slot.body}`).toBe(told);
        checked++;
      });
    });
    expect(checked).toBeGreaterThan(30_000);
  });

  it("FAME-001 FAME-002 names somebody for any chart, and the claim is true for both", async () => {
    await fc.assert(
      fc.property(birth, (at) => {
        const matches = matchChart(people, chartAt(at), { language: "ta", limit: 20 });
        expect(matches).toHaveLength(20);
        for (const { person, shared } of matches) {
          for (const [slot, sign] of claims(shared)) {
            expect(signAt(slot, at)).toBe(sign);
            if (person.born < "1900") continue;
            expect(signAt(slot, noonOnBirthDay(person.born)), person.id).toBe(sign);
          }
        }
      }),
    );
  });

  it("FAME-006 finds a person again from the signs of their own day", async () => {
    await fc.assert(
      fc.property(fc.nat(people.list.length - 1), (row) => {
        const own = (chart: string) =>
          Object.fromEntries(
            SLOTS.flatMap((slot, index) => {
              const sign = people.signs[row * SLOTS.length + index];
              return slot.chart === chart && sign ? [[slot.body, sign]] : [];
            }),
          );
        const matches = matchBoard(people, { D1: own("D1"), D9: own("D9") }, EVERYONE);
        expect(matches.map(({ person }) => person.id)).toContain(people.list[row]?.id);
      }),
    );
  });
});
