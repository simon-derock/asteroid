import { expect, type Page, test } from "@playwright/test";

async function fillRow(page: Page, row: number, day: string, from: string, to: string) {
  const slot = page.locator(".slot").nth(row);
  await slot.locator(".mini-day input").fill(day);
  await slot.locator(".mini-month select").selectOption("1");
  await slot.locator(".mini-year input").fill("2027");
  for (const [index, time] of [from, to].entries()) {
    await slot.locator(".mini-hour select").nth(index).selectOption(time.slice(0, 2));
    await slot.locator(".mini-minute input").nth(index).fill(time.slice(3));
  }
}

test("MUH-003 compares real times by the engine, in the order they were typed", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("asteroid.language.v1", "en"));
  // Jupiter is in Simmam on the first two dates and back in Kadagam on the third.
  await page.goto("./#/board/1.jua05m");
  await page.getByRole("button", { name: "Looking for" }).click();
  await page.getByRole("link", { name: "Compare times you were given" }).click();
  await page.getByRole("button", { name: "Add another time" }).click();
  await fillRow(page, 0, "15", "09:30", "12:00");
  await fillRow(page, 1, "14", "09:30", "12:00");
  await fillRow(page, 2, "29", "22:00", "02:00");
  await page.getByRole("button", { name: "Compare", exact: true }).click();

  const columns = page.locator(".column");
  await expect(columns).toHaveCount(3);
  // SPEC.md section 20: Thai 1 in 2027 is 15 January, because the Sun enters after sunset.
  await expect(columns.nth(0)).toContainText("Friday, Thai 1");
  await expect(columns.nth(1)).toContainText("Thursday, Margazhi 30");
  await expect(columns.nth(0)).toContainText("Jupiter in Simmam");
  await expect(columns.nth(2)).not.toContainText("Jupiter");
  await expect(page.getByText("No astrologer has approved a rule yet")).toHaveCount(1);
});
