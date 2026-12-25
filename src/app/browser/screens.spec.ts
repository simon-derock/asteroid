import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

type Language = "ta" | "en";

async function open(page: Page, hash: string, language: Language = "en"): Promise<void> {
  await page.addInitScript((kept) => localStorage.setItem("asteroid.language.v1", kept), language);
  await page.goto(`./${hash}`);
  await expect(page.locator("h1")).toBeVisible();
}

/** An invented birth. No real person's details belong in a test (PRIV-005). */
async function fillBirth(page: Page, town: string, date: readonly string[], time: string) {
  const [day = "", month = "", year = ""] = date;
  await page.locator(".mini-day input").fill(day);
  await page.locator(".mini-month select").selectOption(month);
  await page.locator(".mini-year input").fill(year);
  await page.locator(".mini-hour select").selectOption(time.slice(0, 2));
  await page.locator(".mini-minute input").fill(time.slice(3));
  await page.getByRole("combobox", { name: "Place of birth" }).fill(town);
  await page.locator(".place-option").first().click();
  await page.getByRole("button", { name: "Show the chart" }).click();
}

test("TIME-005 the panchangam shows the calendar day and the Tamil day together", async ({
  page,
}) => {
  await open(page, "#/day");
  await expect(page.getByRole("region", { name: "Calendar day" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Tamil day" })).toBeVisible();
  await expect(page.locator(".now").first()).toBeVisible();
  const before = await page.locator(".is-calendar .page-day").textContent();
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.locator(".is-calendar .page-day")).not.toHaveText(before ?? "");
  await expect(page.locator(".now")).toHaveCount(0);
});

test("TIME-001 a town is found and chosen with the keyboard", async ({ page }) => {
  await open(page, "#/day");
  const field = page.getByRole("combobox", { name: "Place" });
  await field.fill("mad");
  await expect(page.locator(".place-option")).toHaveCount(1);
  await field.press("Enter");
  await expect(page.locator(".day-place")).toHaveText("Madurai, Tamil Nadu, India");
});

test("CHART-002 VARGA-001 the birth chart is South Indian and has 16 charts", async ({ page }) => {
  await open(page, "#/birth");
  await fillBirth(page, "Madurai", ["3", "2", "2001"], "04:05");
  await expect(page.locator('[data-square="birth-D1-12"]')).toBeVisible();
  const pick = page.getByRole("combobox", { name: "Chart" });
  await expect(pick.locator("option")).toHaveCount(16);
  await pick.selectOption("D60");
  await expect(page.locator('[data-square^="birth-D60-"]')).toHaveCount(12);
  await expect(page.locator('[data-square^="birth-D60-"] [data-token]')).toHaveCount(10);
  // Rasi and Navamsa stay beside the chart that is chosen.
  await expect(page.locator(".ring")).toHaveCount(3);
  await expect(page.locator('[data-square^="birth-D1-"] .entry-degree')).toHaveCount(10);
  await expect(page.getByText("changes about every 2 minutes")).toBeVisible();
  expect(page.url()).not.toMatch(/2001|04|Madurai/);
});

test("TIME-002 a repeated time is never resolved silently", async ({ page }) => {
  await open(page, "#/birth");
  await fillBirth(page, "London", ["28", "10", "2001"], "01:30");
  await expect(page.getByText("came twice")).toBeVisible();
  await expect(page.locator(".ring")).toHaveCount(0);
  await page.getByRole("button", { name: /The second time/ }).click();
  await expect(page.locator(".ring").first()).toBeVisible();
});

test("FAME-001 one person and one shared thing, and a tap shows the next", async ({ page }) => {
  await open(page, "#/birth");
  await fillBirth(page, "Madurai", ["3", "2", "2001"], "04:05");
  const name = page.locator(".person strong");
  const first = await name.textContent();
  await page.getByRole("button", { name: "Next person" }).click();
  await expect(name).not.toHaveText(first ?? "");
});

test("CHART-003 CHART-005 CHART-006 the sheet has a table of planets, of houses and of each dasa level", async ({
  page,
}) => {
  await open(page, "#/birth");
  await fillBirth(page, "Madurai", ["3", "2", "2001"], "04:05");
  const table = (name: string) => page.getByRole("region", { name, exact: true }).locator("table");
  await expect(table("Where each planet is").locator("tbody tr")).toHaveCount(10);
  await expect(table("Houses").locator("tbody tr")).toHaveCount(12);
  await expect(table("Vimshottari dasa").locator(".is-now")).toHaveCount(1);
  await expect(page.locator(".is-dasa")).toHaveCount(4);
  const numbers = table("Houses").locator("tbody tr td:last-child");
  const points = (await numbers.allTextContents()).map(Number);
  expect(points.reduce((sum, one) => sum + one, 0)).toBe(337);

  // Nothing on the sheet runs past the edge of its frame, in either language, on any screen.
  for (const language of ["en", "ta"]) {
    if (language === "ta") await page.getByRole("button", { name: "தமிழ்" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.locator(".sheet .table").first()).toBeVisible();
    for (const width of [320, 412, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const cut = () =>
        page
          .locator(".sheet > .panel, .sheet .square, .sheet .page")
          .evaluateAll((boxes) => [
            ...boxes
              .filter((box) => box.scrollWidth > box.clientWidth + 1)
              .map((box) => box.textContent),
            ...(document.documentElement.scrollWidth > innerWidth ? ["the page"] : []),
          ]);
      await expect.poll(cut, `${language} ${width}`).toEqual([]);
    }
  }
});

test("PRIV-004 saved charts are deleted in one step", async ({ page }) => {
  await open(page, "#/birth");
  await fillBirth(page, "Madurai", ["3", "2", "2001"], "04:05");
  await page.getByLabel("Name").fill("Invented person");
  await page.getByRole("button", { name: "Save on this device" }).click();
  await expect(page.getByText("Saved on this device.")).toBeVisible();
  await page.getByRole("button", { name: "Change the details" }).click();
  await expect(page.getByRole("button", { name: "Open Invented person" })).toBeVisible();
  await page.getByRole("button", { name: "Delete all saved charts" }).click();
  await expect(page.getByText("All saved charts are deleted.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("asteroid.charts.v1"))).toBeNull();
});

test("L10N-001 one button changes the whole app to the other language", async ({ page }) => {
  await open(page, "#/about");
  await page.getByRole("button", { name: "தமிழ்" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ta");
  for (const hash of ["#/about", "#/", "#/day", "#/birth", "#/compare"]) {
    await page.goto(`./${hash}`);
    await expect(page.locator("h1")).toHaveText(/\p{Script=Tamil}/u);
    const text = await page.locator("body").innerText();
    expect(text.replace("English", ""), hash).not.toMatch(/[A-Za-z]/);
  }
});

for (const language of ["ta", "en"] as const) {
  for (const scheme of ["light", "dark"] as const) {
    test(`no screen has an accessibility problem in ${language}, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      for (const hash of ["#/day", "#/birth", "#/about", "#/compare"]) {
        await open(page, hash, language);
        if (hash === "#/day") await expect(page.locator(".limb").first()).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations, hash).toEqual([]);
        const [content, screen] = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          innerWidth,
        ]);
        expect(content, hash).toBeLessThanOrEqual(screen ?? 0);
      }
    });
  }
}
