import type { Finding } from "../present/index.ts";
import { type ApprovedRule, evaluate, momentAt, needsPlace } from "../rules/index.ts";
import { sourcesAt } from "../solver/index.ts";
import type { UtcMs } from "../units/instant.ts";
import type { Loaded } from "./data.ts";
import type { Site } from "./site.ts";

/**
 * Every approved rule, judged at one instant. All of them are handed to the door of `src/present`,
 * which lets only strengths that hold go through (POS-001). Near the poles there is no Lagnam, so
 * rules that need one cannot be judged there.
 */
export function findingsAt(
  { index, rules }: Loaded,
  site: Site,
  at: UtcMs,
  only: (rule: ApprovedRule) => boolean = () => true,
): readonly Finding[] {
  const sources = sourcesAt(index, site);
  const moment = momentAt(sources, at);
  return rules
    .filter((rule) => only(rule) && (sources.lagnamAt !== undefined || !needsPlace(rule.when)))
    .map((rule) => ({ kind: "rule", ...rule, trace: evaluate(rule.when, moment) }));
}
