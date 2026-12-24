import { describe, expect, it } from "vitest";

// Contrast of the colours that are used together, by the formula of WCAG 2.2.

// The app is compiled without the types of Node, so that it cannot use them by mistake. This test
// needs one function, because Vitest hands out style sheets empty.
const files: string = "node:fs";
const { readFileSync } = (await import(files)) as {
  readFileSync(path: URL, encoding: "utf8"): string;
};
const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

function block(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no block ${selector}`);
  const text = css.slice(start, css.indexOf("}", start));
  return new Map(
    [...text.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1] ?? "", m[2] ?? ""]),
  );
}

const light = block(":root");
const byDevice = block(':root:not([data-theme="light"])');
const byChoice = block(':root[data-theme="dark"]');
const dark = new Map([...light, ...byChoice]);

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(theme: Map<string, string>, one: string, other: string): number {
  const [a, b] = [one, other].map((name) => {
    const colour = theme.get(name);
    if (!colour) throw new Error(`no colour ${name}`);
    return luminance(colour);
  });
  const [low = 0, high = 0] = [a ?? 0, b ?? 0].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

const PLANETS = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"];
const TEXT: readonly (readonly [string, string])[] = [
  ...["wall", "paper", "tile", "tile-light", "tile-dim"].map((on) => ["ink", on] as const),
  ...["wall", "paper", "tile-dim"].map((on) => ["ink-soft", on] as const),
  ...["wall", "paper"].map((on) => ["act", on] as const),
  ["on-act", "act"],
  ["on-lit", "lit"],
  ...["open", "dawn", "day", "dusk", "night"].map(
    (sky) => [`on-sky-${sky}`, `sky-${sky}`] as const,
  ),
  ...PLANETS.map((planet) => [`on-${planet}`, planet] as const),
];

describe("colours", () => {
  for (const [name, theme] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    it(`gives text at least 4.5 to 1 in the ${name} theme`, () => {
      for (const [text, on] of TEXT) {
        expect(contrast(theme, text, on), `${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`gives the frame of a control at least 3 to 1 in the ${name} theme`, () => {
      for (const on of ["wall", "paper"]) {
        expect(contrast(theme, "line", on), on).toBeGreaterThanOrEqual(3);
      }
      expect(contrast(theme, "lit-line", "tile-dim")).toBeGreaterThanOrEqual(3);
    });
  }

  it("is equally dark when the device asks for it and when the user does", () => {
    expect([...byDevice]).toEqual([...byChoice]);
  });
});
