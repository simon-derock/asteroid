import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { startHost } from "./support/host.ts";
import { SITE } from "./support/release.ts";

const LANGUAGES = ["ta", "en"] as const;

/** Every host that this browser window asks for anything, workers included. */
function hostsAsked(context: BrowserContext): Set<string> {
  const hosts = new Set<string>();
  context.on("request", (request) => hosts.add(new URL(request.url()).origin));
  context.on("page", (page) => {
    page.on("websocket", (socket) => hosts.add(new URL(socket.url()).origin));
  });
  return hosts;
}

/** Everything the page complains about, such as something the security policy refused. */
function complaints(page: Page): string[] {
  const all: string[] = [];
  page.on("pageerror", (error) => all.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") all.push(message.text());
  });
  return all;
}

async function speak(page: Page, language: (typeof LANGUAGES)[number]): Promise<void> {
  await page.addInitScript((kept) => localStorage.setItem("asteroid.language.v1", kept), language);
}

/** Uses the main thing on every screen. `address` ends with a slash. */
async function useEverything(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await page.locator('[data-piece="moon"]').click();
  await page.locator('.is-lit[data-square^="D1-"]').first().click();
  await expect(page.locator('[data-square^="D1-"] [data-token="moon"]')).toBeVisible();
  // A date torn from the calendar means that a search has found something.
  await expect(page.locator(".slide-D1 .page-day")).toBeVisible();

  await page.goto(`${address}#/day`);
  await expect(page.locator(".limb").first()).toBeVisible();
  await page.goto(`${address}#/birth`);
  await expect(page.locator("h1")).toBeVisible();
  await page.goto(`${address}#/about`);
  await expect(page.locator("h1")).toBeVisible();
}

for (const language of LANGUAGES) {
  test(`PRIV-001 BUD-007 a whole visit in ${language} stays on our own host`, async ({
    context,
    baseURL,
  }) => {
    const hosts = hostsAsked(context);
    const page = await context.newPage();
    const complained = complaints(page);
    await speak(page, language);
    await useEverything(page, baseURL ?? "");
    expect([...hosts]).toEqual([new URL(baseURL ?? "").origin]);
    expect(complained).toEqual([]);
  });

  test(`PRIV-003 every screen works in ${language} without a connection`, async ({ context }) => {
    const host = await startHost(SITE);
    try {
      const first = await context.newPage();
      await speak(first, language);
      await first.goto(host.address);
      await first.waitForFunction(
        () => navigator.serviceWorker.controller?.state === "activated",
        undefined,
        { timeout: 20_000 },
      );
      await first.close();
    } finally {
      await host.close();
    }
    const page = await context.newPage();
    const complained = complaints(page);
    await speak(page, language);
    await useEverything(page, host.address);
    // Looking for a new release is the only thing that cannot work now.
    expect(complained.filter((text) => !text.includes("sw.js"))).toEqual([]);
  });
}

test("PRIV-003 the app can be installed on a phone", async ({ page }) => {
  await page.goto("./");
  const link = page.locator('link[rel="manifest"]');
  const address = await link.evaluate((element) => (element as HTMLLinkElement).href);
  const manifest = await (await page.request.get(address)).json();
  expect(new URL(manifest.start_url, address).href).toBe(page.url().replace(/#.*/, ""));
  for (const icon of manifest.icons) {
    const answer = await page.request.get(new URL(icon.src, address).href);
    expect(answer.headers()["content-type"], icon.src).toBe(icon.type);
  }
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
});
