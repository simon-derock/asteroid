import { loadSky, type Sha256 } from "../ephemeris/index.ts";
import { type ApprovedRule, parseRulebook, rulesForUsers } from "../rules/index.ts";
import { openIndex, type SkyIndex } from "../solver/index.ts";
import { type UtcMs, utcMs } from "../units/instant.ts";
import { readZoneData, type ZoneData } from "../units/zone-index.ts";

/** Everything the engine needs from outside. Reading files and the clock is up to the caller. */
export interface EngineData {
  /** `data/ephemeris/manifest.json`, parsed, and the bytes of the file it names. */
  readonly ephemeris: { readonly manifest: unknown; readonly bytes: Uint8Array };
  readonly sha256: Sha256;
  /** `data/zones/zones.json`, parsed. */
  readonly zones: unknown;
  /** Every rule file, parsed. Drafts may be among them: they are dropped here (RULE-005). */
  readonly rulebook: readonly unknown[];
  /** `data/places/places.json`, parsed. Asked for once, when it is first needed. */
  readonly places: () => Promise<unknown>;
  /** `data/people/people.json`, parsed. Asked for once, when it is first needed. */
  readonly people: () => Promise<unknown>;
  /** The present moment, in milliseconds since 1970, such as `Date.now`. */
  readonly now: () => number;
  /**
   * Resolves once everything that waits has had its turn, such as a message to the worker. With it,
   * the engine finds the sign changes of all years ahead of time, a few milliseconds at once.
   */
  readonly rest?: () => Promise<void>;
}

/** The data after checking, ready to be used by every method. */
export interface Loaded {
  readonly index: SkyIndex;
  readonly zones: ZoneData;
  readonly rules: readonly ApprovedRule[];
  readonly now: () => UtcMs;
}

/** Throws when a file is damaged or does not belong to its manifest (EPH-006). */
export async function load(data: EngineData): Promise<Loaded> {
  const { manifest, bytes } = data.ephemeris;
  const result = await loadSky(manifest, bytes, data.sha256);
  if (!result.ok) throw new Error(`the planet data cannot be used: ${result.message}`);
  const rulebook = parseRulebook(data.rulebook);
  if (!rulebook.ok) throw new Error(`the rulebook cannot be used: ${firstOf(rulebook.problems)}`);
  return {
    index: openIndex(result.sky),
    zones: readZoneData(data.zones),
    rules: rulesForUsers(rulebook.value),
    now: () => utcMs(Math.floor(data.now())),
  };
}

function firstOf(problems: readonly { readonly path: string; readonly message: string }[]): string {
  const [first] = problems;
  return first ? `${first.path}: ${first.message}` : "unknown";
}
