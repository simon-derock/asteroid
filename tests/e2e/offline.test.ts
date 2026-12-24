import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { type Host, startHost } from "./support/host.ts";
import { copyOfSite, nextRelease } from "./support/release.ts";

// Each test has its own host, which it can move to another release or switch off.
let host: Host;
let folders: string[] = [];

const keep = (folder: string): string => {
  folders.push(folder);
  return folder;
};

test.beforeEach(async () => {
  host = await startHost(keep(copyOfSite()));
});
test.afterEach(async () => {
  await host.close();
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
  folders = [];
});

/** A release is fetched and checked as a whole, which takes a slow machine many seconds. */
const INSTALL = { timeout: 20_000 };

/** Opens the app and waits until its service worker is in charge of the page. */
async function visit(page: Page): Promise<void> {
  await page.goto(host.address);
  await page.waitForFunction(
    () => navigator.serviceWorker.controller?.state === "activated",
    undefined,
    INSTALL,
  );
}

/** What `nextRelease` wrote into the page, or null on the first release. */
const shown = (page: Page) => page.locator("html").getAttribute("data-release");
const kept = (page: Page): Promise<string[]> => page.evaluate(() => caches.keys());
const workerStates = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return { installing: registration?.installing?.state, waiting: registration?.waiting?.state };
  });
/** The browser looks for a new release about a second after a page has loaded. */
const waitForNewRelease = (page: Page): Promise<void> =>
  expect
    .poll(() => workerStates(page), INSTALL)
    .toEqual({ installing: undefined, waiting: "installed" });

test("PRIV-003 opens without a connection after one visit", async ({ page, context }) => {
  await visit(page);
  await host.close();

  for (const address of ["", "index.html", "?from=home", "#board"]) {
    const again = await context.newPage();
    const problems: string[] = [];
    again.on("requestfailed", (request) => problems.push(request.url()));
    again.on("pageerror", (error) => problems.push(error.message));
    await again.goto(host.address + address);
    await expect(again.locator("#root > *").first()).toBeVisible();
    expect(problems).toEqual([]);
    await again.close();
  }
});

test("PRIV-003 fetches nothing at all on the second visit", async ({ page }) => {
  await visit(page);
  const before = host.asked.length;
  await page.reload({ waitUntil: "networkidle" });
  // The browser itself may look for a newer service worker.
  expect(host.asked.slice(before).filter((path) => !path.endsWith("/sw.js"))).toEqual([]);
});

test("PRIV-003 a new release waits until the old pages are closed", async ({ page, context }) => {
  await visit(page);
  host.publish(keep(nextRelease("Second")));
  await page.reload();
  await waitForNewRelease(page);
  await page.reload();
  expect(await shown(page)).toBeNull();
  expect(await kept(page)).toHaveLength(2);

  await page.goto("about:blank");
  await page.close();
  // The browser changes over shortly after the last page is gone.
  await expect(async () => {
    const next = await context.newPage();
    await next.goto(host.address);
    const seen = [await shown(next), (await kept(next)).length];
    await next.close();
    expect(seen).toEqual(["Second", 1]);
  }).toPass({ timeout: 10_000 });
});

test("PRIV-003 a new release starts at once when the user accepts it", async ({ page }) => {
  await visit(page);
  host.publish(keep(nextRelease("Second")));
  await page.reload();
  await waitForNewRelease(page);
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    registration?.waiting?.postMessage("use this release");
  });
  // The page reloads by itself.
  await expect(page.locator("html")).toHaveAttribute("data-release", "Second");
  await expect.poll(async () => (await kept(page)).length).toBe(1);
});

test("PRIV-003 a damaged release never replaces a working one", async ({ page }) => {
  await visit(page);
  const damaged = keep(nextRelease("Damaged"));
  writeFileSync(join(damaged, "manifest.webmanifest"), '{"name":"half a file');
  host.publish(damaged);
  const before = host.asked.length;
  await page.reload();
  await expect
    .poll(() => host.asked.slice(before), INSTALL)
    .toContain("/asteroid/manifest.webmanifest");
  await expect.poll(() => workerStates(page), INSTALL).toEqual({});

  await host.close();
  await page.reload();
  expect(await shown(page)).toBeNull();
  await expect(page.locator("#root > *").first()).toBeVisible();
});
