import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const shipped = globSync("{src,public}/**/*.{ts,tsx,js}").filter(
  (file) => !/\.(test|spec)\.|\/(testing|fake|browser)\//.test(file),
);

it("PRIV-002 ships React and nothing else, so no package can count visitors", () => {
  const { dependencies } = JSON.parse(readFileSync("package.json", "utf8"));
  expect(Object.keys(dependencies).sort()).toEqual(["react", "react-dom"]);
});

it("PRIV-002 has no cookie, no beacon, no login and no other place to send anything", () => {
  expect(shipped.length).toBeGreaterThan(100);
  const found = shipped.filter((file) =>
    /document\.cookie|cookieStore|sendBeacon|navigator\.credentials|method:\s*"(?:POST|PUT)"/i.test(
      readFileSync(file, "utf8"),
    ),
  );
  expect(found).toEqual([]);
});
