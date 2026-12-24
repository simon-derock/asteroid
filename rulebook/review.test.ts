import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { RuleFile } from "./testing/form.ts";

const sheet = readFileSync(new URL("./review.ta.md", import.meta.url), "utf8");
const lines = sheet.split("\n").filter((line) => line.includes("☐"));
const files = globSync("{yogas,opening}/*.json", { cwd: import.meta.dirname }).sort();

it("RULE-005 the astrologer's sheet has one line for every rule, with its name, page and boxes", () => {
  expect(lines).toHaveLength(files.length);
  for (const file of files) {
    const rule: RuleFile = JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
    const own = lines.filter((line) => line.includes(`[${rule.name.ta}](${file})`));
    expect(own, rule.id).toHaveLength(1);
    expect(own[0], rule.id).toContain(`](${rule.source.link})`);
    expect(own[0]?.match(/☐/g), rule.id).toHaveLength(3);
  }
});
