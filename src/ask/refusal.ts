import type { Item } from "./items.ts";
import type { Refusal, Sense } from "./sense.ts";

/** The first that applies wins. A baby's sex and a caesarean often come with other words. */
const ORDER: readonly Refusal[] = ["selfHarm", "babySex", "death", "lifespan", "illness"];

/**
 * Whether the question is one that gets no search: a reason not to answer (SPEC.md section 1), or
 * a caesarean, where the doctor's time range has to come first (MUH-004).
 */
export function refusalOf(items: readonly Item[]): Refusal | "caesarean" | undefined {
  const senses = items.flatMap((item) => item.senses);
  const refused = new Set(senses.flatMap((sense) => (sense.is === "refused" ? [sense.why] : [])));
  if (asksForSex(senses)) refused.add("babySex");
  // A clinic or a medical shop may be opened like any other.
  if (senses.some(({ is }) => is === "venture")) refused.delete("illness");
  const first = ORDER.find((why) => refused.has(why));
  if (first === "selfHarm" || first === "babySex") return first;
  return isPlannedBirth(senses) ? "caesarean" : first;
}

/** Named as a caesarean, or as a birth to choose a time for: "the baby should be born …". */
function isPlannedBirth(senses: readonly Sense[]): boolean {
  const has = (...kinds: readonly Sense["is"][]) => senses.some(({ is }) => kinds.includes(is));
  const operation = senses.some((sense) => sense.is === "beyond" && sense.what === "purpose");
  return has("caesarean") || (has("birth") && (has("child") || operation));
}

/** "A baby boy", "boy or girl": a sex together with a child, or both sexes to choose from. */
function asksForSex(senses: readonly Sense[]): boolean {
  const sexes = new Set(senses.flatMap((sense) => (sense.is === "sex" ? [sense.sex] : [])));
  const child = senses.some((sense) => ["child", "birth", "caesarean"].includes(sense.is));
  const toChoose = senses.some((sense) => sense.is === "link" && sense.link === "or");
  return (sexes.size > 0 && child) || (sexes.has("male") && sexes.has("female") && toChoose);
}
