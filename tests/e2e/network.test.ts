import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { startHost } from "./support/host.ts";
import { copyOfSite, SITE } from "./support/release.ts";

test("PRIV-001 the page itself cannot reach another host", async ({ page }) => {
  const other = await startHost(SITE);
  await page.goto("./");
  const answer = await page.evaluate(
    (address) =>
      fetch(address, { mode: "no-cors" }).then(
        () => "reached",
        () => "refused",
      ),
    other.address,
  );
  expect(answer).toBe("refused");
  expect(other.asked).toEqual([]);
  await other.close();
});

test("PRIV-001 a worker cannot reach another host either", async ({ page }) => {
  const other = await startHost(SITE);
  const site = copyOfSite();
  // A worker without the app's own guard, to see what the service worker does alone.
  writeFileSync(
    join(site, "probe.js"),
    `fetch(${JSON.stringify(other.address)}, { mode: "no-cors" })
      .then(() => postMessage("reached"), () => postMessage("refused"));`,
  );
  const host = await startHost(site);
  const probe = (target: Page) =>
    target.evaluate(
      () =>
        new Promise((resolve) => {
          new Worker("probe.js").onmessage = (event) => resolve(event.data);
        }),
    );

  try {
    await page.goto(host.address);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
    expect(await probe(page)).toBe("refused");
    expect(other.asked).toEqual([]);

    // Without the service worker the same probe gets through, so this test can fail.
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration())?.unregister();
    });
    await page.goto("about:blank");
    await page.goto(host.address, { waitUntil: "commit" });
    expect(await probe(page)).toBe("reached");
  } finally {
    await Promise.all([host.close(), other.close()]);
    rmSync(site, { recursive: true, force: true });
  }
});
