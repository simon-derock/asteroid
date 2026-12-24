import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// The comparison of fixed times (MUH-003), with invented answers.

async function open(page: Page, hash: string, language: "ta" | "en"): Promise<void> {
  await page.addInitScript((kept) => localStorage.setItem("asteroid.language.v1", kept), language);
  await page.goto(`./${hash}`);
  await expect(page.locator("h1")).toBeVisible();
}

/** Types a whole row without a pointer: each field is reached with the Tab key. */
async function typeRow(page: Page, row: number, day: string, from: string, to: string) {
  await page.locator(".slot").nth(row).locator(".mini-day input").focus();
  const { keyboard } = page;
  await keyboard.type(day);
  await keyboard.press("Tab");
  await page.locator(":focus").selectOption("1");
  await keyboard.press("Tab");
  await keyboard.type("2027");
  for (const time of [from, to]) {
    await keyboard.press("Tab");
    await page.locator(":focus").selectOption(time.slice(0, 2));
    await keyboard.press("Tab");
    await keyboard.press("ControlOrMeta+a");
    await keyboard.type(time.slice(3));
  }
}

test("MUH-003 times are typed with the keyboard and compared in the same order", async ({
  page,
}) => {
  await open(page, "#/board/1.jua05m", "en");
  await page.getByRole("button", { name: "Looking for" }).press("Enter");
  await page.getByRole("link", { name: "Compare times you were given" }).press("Enter");
  await expect(page.locator(".slot")).toHaveCount(2);

  await page.getByRole("button", { name: "Compare", exact: true }).press("Enter");
  await expect(page.getByRole("alert")).toHaveCount(2);
  await expect(page.locator(".column")).toHaveCount(0);

  await typeRow(page, 0, "22", "09:30", "12:00");
  await typeRow(page, 1, "15", "22:00", "02:15");
  await expect(page.locator(".slot").nth(1)).toContainText("ends on the next day");
  await page.keyboard.press("Enter");
  await expect(page.locator(".column h3")).toHaveText([/22 January 2027/, /15 January 2027/]);
  await expect(page.locator(".compared")).toBeFocused();
  // Nothing of it goes into the address, so a shared link cannot give it away.
  expect(page.url()).not.toMatch(/2027|22/);

  await page.getByRole("button", { name: "Add another time" }).press("Enter");
  await expect(page.locator(".slot")).toHaveCount(3);
  await page.getByRole("button", { name: "Remove time 1" }).press("Enter");
  await expect(page.locator(".slot .mini-day input").first()).toHaveValue("15");

  // Looking at the panchangam of a day and coming back keeps everything.
  await page.locator(".column").first().getByRole("button").press("Enter");
  await expect(page.locator(".is-calendar .page-day")).toHaveText("22");
  await page.goBack();
  await expect(page.locator(".column")).toHaveCount(2);
  await expect(page.locator(".slot")).toHaveCount(2);
});

for (const language of ["ta", "en"] as const) {
  test(`MUH-003 the comparison reads well at every width in ${language}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "#/compare", language);
    await typeRow(page, 0, "15", "09:30", "12:00");
    await typeRow(page, 1, "22", "18:00", "21:30");
    await page.keyboard.press("Enter");
    await expect(page.locator(".column")).toHaveCount(2);
    if (language === "ta") {
      const text = await page.locator("main").innerText();
      expect(text).not.toMatch(/[A-Za-z]/);
    }
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      // Both are measured in one step, because the page may still be settling into its new width.
      const sideBySide = () =>
        page.locator(".column").evaluateAll((columns) => {
          const [first, second] = columns.map((column) => column.getBoundingClientRect().top);
          return first === second;
        });
      await expect.poll(sideBySide, `${width}`).toBe(width >= 768);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over, `${width}`).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations, `${width}`).toEqual([]);
    }
  });
}
