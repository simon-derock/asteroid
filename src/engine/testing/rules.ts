import { REAL_DATA } from "./real-data.ts";

// Tests only. No astrologer has approved a rule yet, so the tests approve some themselves.

interface RuleFile {
  readonly id: string;
  readonly effect: "supports" | "weakens" | "neutral";
  readonly status: string;
}

export const RULE_FILES = REAL_DATA.rulebook as readonly RuleFile[];

/** The same rule after an approval: nothing else in the file changes. */
export const approved = <T extends object>(rule: T) => ({
  ...rule,
  status: "approved",
  approvedBy: "An invented astrologer, for a test",
  notes: [],
});

/** Jupiter in the 1st, 4th, 7th or 10th from the Moon: easy to check on a chart by hand. */
export const INVENTED_RULE = {
  id: "yoga.invented.a",
  name: { ta: "சோதனை யோகம்", en: "Test Yoga" },
  source: { text: "Brihat Jataka", verse: "1.1" },
  variant: "invented for a test",
  effect: "supports",
  status: "draft",
  explanation: { ta: "இது ஒரு சோதனை.", en: "This is a test." },
  when: { kind: "inHouse", body: "jupiter", from: "moon", houses: [1, 4, 7, 10] },
  examples: [{ holds: true, longitudes: { moon: 0, jupiter: 0 } }],
};
