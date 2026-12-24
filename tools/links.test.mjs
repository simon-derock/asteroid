import { describe, expect, it } from "vitest";
import { brokenExample, brokenLinks, headingAnchors, linksIn } from "./links.mjs";

const FENCE = "`".repeat(3);

describe("links", () => {
  it("finds every kind of link and skips code", () => {
    const text = [
      'See [one](a.md) and ![two](b.png "Two"), <https://example.org/x>.',
      "[three]: c.md",
      '<a href="d.md">four</a> `[no](code.md)`',
      `${FENCE}md`,
      "[no](fence.md)",
      FENCE,
      "[five](e.md#part)",
    ].join("\n");
    expect(linksIn(text)).toEqual([
      { line: 1, target: "a.md" },
      { line: 1, target: "b.png" },
      { line: 1, target: "https://example.org/x" },
      { line: 2, target: "c.md" },
      { line: 3, target: "d.md" },
      { line: 7, target: "e.md#part" },
    ]);
  });

  it("names headings the way GitHub does", () => {
    const text = `# 1. What it is, and \`why\`\n## தமிழ் நாள்\n## Same\n## Same\n${FENCE}sh\n# no\n${FENCE}\n`;
    expect(headingAnchors(text)).toEqual(["1-what-it-is-and-why", "தமிழ்-நாள்", "same", "same-1"]);
  });

  it("reports a missing file and a missing heading, from the folder of the document", () => {
    const files = { "docs/b.md": "# Here", LICENSE: "" };
    const text = "[a](b.md#here) [b](b.md#gone) [c](c.md) [d](../LICENSE) [e](#top)\n# Top";
    expect(brokenLinks("docs/a.md", text, (path) => files[path])).toEqual([
      "docs/a.md:1: no heading for b.md#gone",
      "docs/a.md:1: c.md does not exist",
    ]);
  });
});

describe("examples", () => {
  const check = (language, code) =>
    brokenExample(language, code, ["check"], (path) => path === "tools/backup.sh");

  it("wants every npm script and file in a shell block to exist", () => {
    expect(check("sh", "npm run check\nbash tools/backup.sh /x")).toBeUndefined();
    expect(check("sh", "npm run chekc")).toBe('there is no script "chekc"');
    expect(check("sh", "node tools/gone.mjs")).toBe("there is no file tools/gone.mjs");
  });

  it("parses JSON and TypeScript", () => {
    expect(check("json", '{"a": 1}')).toBeUndefined();
    expect(check("json", "{a: 1}")).toMatch(/JSON/);
    expect(check("ts", "const a: number = 1;")).toBeUndefined();
    expect(check("ts", "const = 1;")).toBeTypeOf("string");
  });

  it("runs a block marked as run", () => {
    expect(check("ts run", "const a: number = 1; if (a !== 1) throw new Error()")).toBeUndefined();
    expect(check("ts run", 'throw new Error("4 is not 5")')).toMatch("4 is not 5");
  });
});
