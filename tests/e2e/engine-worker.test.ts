import { expect, test } from "@playwright/test";
import { startHost } from "./support/host.ts";
import { SITE } from "./support/release.ts";

test("SOLVE-009 the engine runs in a worker of its own", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("h1")).toBeVisible();
  expect(page.workers().map((worker) => new URL(worker.url()).pathname)).toEqual([
    expect.stringMatching(/^\/asteroid\/assets\/engine\.worker-[\w-]+\.js$/),
  ]);
});

test.describe("before the service worker is there", () => {
  test.use({ serviceWorkers: "block" });

  test("PRIV-001 the engine cannot reach another host on the first visit", async ({ page }) => {
    const other = await startHost(SITE);
    try {
      await page.goto("./");
      await expect(page.locator("h1")).toBeVisible();
      const [engine] = page.workers();
      const answers = await engine?.evaluate(
        async (address) => [
          await fetch(address, { mode: "no-cors" }).then(
            () => "reached",
            () => "refused",
          ),
          ...["XMLHttpRequest", "WebSocket", "EventSource"].filter((name) => name in globalThis),
        ],
        other.address,
      );
      expect(answers).toEqual(["refused"]);
      expect(other.asked).toEqual([]);
    } finally {
      await other.close();
    }
  });
});
