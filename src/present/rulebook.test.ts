import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Bilingual } from "./bilingual.ts";
import { citation } from "./citation.ts";
import { sourceTitle } from "./terms.ts";
import { textProblems } from "./text-check.ts";

interface RuleFile {
  readonly id: string;
  readonly name: Bilingual;
  readonly effect: string;
  readonly source: { readonly text: string; readonly verse: string };
}

// Only names and sources of supporting rules can reach the interface.
const files = [...globSync("rulebook/yogas/*.json"), ...globSync("rulebook/opening/*.json")];
const rules = files.map((file) => JSON.parse(readFileSync(file, "utf8")) as RuleFile);

it("POS-007 every supporting rule has a name and a source that may be shown", () => {
  const problems = rules
    .filter(({ effect }) => effect === "supports")
    .flatMap(({ id, name, source }) => {
      expect(() => [citation(source.verse), sourceTitle(source.text)], id).not.toThrow();
      return (["ta", "en"] as const).flatMap((language) =>
        textProblems(name[language], language).map((problem) => ({ id, ...problem })),
      );
    });
  expect(problems).toEqual([]);
});
