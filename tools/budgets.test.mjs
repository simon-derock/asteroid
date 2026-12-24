import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { firstLoad, transferSize } from "./budgets.mjs";

const repeated = Buffer.from("asteroid ".repeat(1000));

it("BUD-006 counts text as compressed and pictures as they are", () => {
  expect(transferSize("a.js", repeated)).toBeLessThan(200);
  expect(transferSize("planets.bin", repeated)).toBeLessThan(200);
  expect(transferSize("a.png", repeated)).toBe(9000);
  expect(transferSize("font.woff2", repeated)).toBe(9000);
});

it("BUD-006 never counts more than the file itself", () => {
  expect(transferSize("a.txt", Buffer.from("a"))).toBe(1);
});

it("BUD-006 counts every file of the build, the largest first", () => {
  const folder = mkdtempSync(join(tmpdir(), "budgets-"));
  try {
    mkdirSync(join(folder, "assets"));
    writeFileSync(join(folder, "index.html"), "a");
    writeFileSync(join(folder, "assets", "b.png"), repeated);
    expect(firstLoad(folder)).toEqual([
      { file: join("assets", "b.png"), bytes: 9000 },
      { file: "index.html", bytes: 1 },
    ]);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
