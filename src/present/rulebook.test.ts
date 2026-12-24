import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Bilingual } from "./bilingual.ts";
import { citation } from "./citation.ts";
import { closing } from "./door.ts";
import { sourceTitle } from "./terms.ts";
import { textProblems } from "./text-check.ts";

interface RuleFile {
  readonly id: string;
  readonly name: Bilingual;
  readonly explanation: Bilingual;
  readonly effect: string;
  readonly source: { readonly text: string; readonly verse: string };
}

// Only names, explanations and sources of supporting rules can reach the interface.
const files = [...globSync("rulebook/yogas/*.json"), ...globSync("rulebook/opening/*.json")];
const rules = files.map((file) => JSON.parse(readFileSync(file, "utf8")) as RuleFile);

it("POS-007 every supporting rule has a name, an explanation and a source that may be shown", () => {
  const problems = rules
    .filter(({ effect }) => effect === "supports")
    .flatMap(({ id, name, explanation, source }) => {
      expect(() => [citation(source.verse), sourceTitle(source.text)], id).not.toThrow();
      return (["ta", "en"] as const).flatMap((language) =>
        [name[language], explanation[language]].flatMap((text) =>
          textProblems(text, language).map((problem) => ({ id, text, ...problem })),
        ),
      );
    });
  expect(problems).toEqual([]);
});

it("RULE-003 every explanation ends with one sentence that can follow what was seen", () => {
  for (const { id, explanation } of rules) {
    for (const language of ["ta", "en"] as const) {
      const said = closing(explanation[language]);
      expect(said, id).toMatch(/^\S.*\.$/u);
      expect(said.match(/[.!?](?=\s|$)/gu), id).toHaveLength(1);
      expect(explanation[language].endsWith(said), id).toBe(true);
    }
  }
});
