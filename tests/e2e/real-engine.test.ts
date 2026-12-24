import { expect, type Page, test } from "@playwright/test";

// The app on the real engine and the real data. Noon in Chennai on the day of SPEC.md section 20.
const NOW = Date.parse("2026-12-24T12:00:00+05:30");

// The worker has a clock of its own, which is set in its script. A stored copy would escape that.
test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.route(/engine\.worker-[^/]+\.js$/, async (route) => {
    const answer = await route.fetch();
    const body = `Date.now = () => ${NOW};\n${await answer.text()}`;
    await route.fulfill({ response: answer, body });
  });
});

async function open(page: Page, hash: string, language: "ta" | "en"): Promise<void> {
  await page.addInitScript((kept) => localStorage.setItem("asteroid.language.v1", kept), language);
  await page.goto(`./${hash}`);
}

const DAY = {
  en: { weekday: "Thursday", month: "Margazhi", other: "தமிழ்" },
  ta: { weekday: "வியாழக்கிழமை", month: "மார்கழி", other: "English" },
};

for (const language of ["ta", "en"] as const) {
  test(`PAN-008 TIME-005 shows the true day in Chennai in ${language}`, async ({ page }) => {
    await open(page, "#/day", language);
    const { weekday, month } = DAY[language];
    const calendar = page.locator(".is-calendar");
    await expect(calendar).toContainText(weekday);
    await expect(calendar.locator(".page-day")).toHaveText("24");
    const tamil = page.locator(".is-tamil");
    await expect(tamil).toContainText(weekday);
    await expect(tamil).toContainText(month);
    await expect(tamil.locator(".page-day")).toHaveText("9");
    await expect(page.locator(".preview")).toHaveCount(0);
  });
}

test("L10N-001 a change of language changes what the engine writes", async ({ page }) => {
  await open(page, "#/day", "en");
  await expect(page.locator(".is-tamil")).toContainText(DAY.en.month);
  await page.getByRole("button", { name: DAY.en.other }).click();
  await expect(page.locator(".is-tamil")).toContainText(DAY.ta.month);
  await expect(page.locator(".is-tamil")).not.toContainText(DAY.en.month);
});

test("SOLVE-004 Jupiter in Kadagam with Saturn in Meenam is right at both ends", async ({
  page,
}) => {
  await open(page, "#/board/1.jua04m.saa12m", "en");
  // Skyfield with DE440s gives 2027-01-25 01:31:54 to 2027-06-03 05:27:41, and no other window
  // before this range of dates ends.
  const results = page.getByRole("region", { name: "Dates that fit" });
  await expect(results).toContainText("1 time fits");
  await expect(results).toContainText("Monday, 25 January 2027");
  await expect(results).toContainText("1:31 am to 3 June, 5:27 am");
});

test("BOARD-002 the Moon can go to every sign in a year", async ({ page }) => {
  await open(page, "", "en");
  await page.locator('[data-piece="moon"]').click();
  const lit = page.locator('.is-lit[data-square^="D1-"]');
  await expect(lit).toHaveCount(12);
  // It passes each sign 13 or 14 times in 365 days.
  for (const count of await lit.locator(".square-count").allTextContents()) {
    expect(count).toMatch(/^1[34]$/);
  }
});

test("ASK-001 a question in Tamil fills the place, the year and both planets", async ({ page }) => {
  await open(page, "", "ta");
  const ask = page.locator(".ask");
  await ask.getByRole("textbox").fill("அடுத்த வருஷம் தஞ்சையில குரு கடகத்தில், சனி மீனத்தில்");
  await ask.locator('button[type="submit"]').click();
  await expect(page.locator('[data-square="D1-4"] [data-token="jupiter"]')).toBeVisible();
  await expect(page.locator('[data-square="D1-12"] [data-token="saturn"]')).toBeVisible();
  await expect(page.locator(".answer-words").first()).toContainText("தஞ்சாவூர்");
  await expect(page.locator(".answer-words").first()).toContainText("2027");
  await expect(page.locator(".window")).toHaveCount(0);

  await page.getByRole("button", { name: "நாட்களைத் தேடு" }).click();
  await expect(page.locator(".window")).toHaveCount(1);
  await expect(page.locator(".window")).toContainText("25 ஜனவரி 2027");
});

test("TIME-001 real towns are found in both scripts, and the day moves there", async ({ page }) => {
  await open(page, "#/day", "en");
  const field = page.getByRole("combobox", { name: "Place" });
  for (const written of ["தஞ்சாவூர்", "Thanjavur"]) {
    await field.fill(written);
    await expect(page.locator(".place-option").first()).toContainText("Thanjavur");
  }
  await page.locator(".place-option").first().click();
  await expect(page.locator(".day-place")).toContainText("Thanjavur");
  await expect(page.locator(".is-tamil")).toContainText("Margazhi");
});

test("FAME-001 a birth chart names a real person and says what is shared", async ({ page }) => {
  await open(page, "#/birth", "en");
  // An invented birth.
  await page.locator(".mini-day input").fill("3");
  await page.locator(".mini-month select").selectOption("2");
  await page.locator(".mini-year input").fill("2001");
  await page.locator(".mini-hour select").selectOption("04");
  await page.locator(".mini-minute input").fill("05");
  await page.getByRole("combobox", { name: "Place of birth" }).fill("Madurai");
  await page.locator(".place-option").first().click();
  await page.getByRole("button", { name: "Show the chart" }).click();
  await expect(page.locator('[data-square^="birth-D1-"] [data-token]')).toHaveCount(10);
  const person = page.locator(".people");
  await expect(person.locator(".person strong")).toHaveText(/\p{L}/u);
  await expect(person.locator(".shared")).toHaveText(/\p{L}/u);
  await expect(person).toContainText("Wikidata");

  // Another dasa opens its own bukthis, and nothing runs past the edge of its frame (CHART-005).
  const levels = page.locator(".is-dasa");
  await expect(levels).toHaveCount(4);
  await levels.first().locator('.pick[aria-pressed="false"]').first().click();
  await expect(levels).toHaveCount(2);
  const chosen = await levels.first().locator('.pick[aria-pressed="true"]').textContent();
  await expect(levels.nth(1).getByRole("heading")).toHaveText(`${chosen} Dasa: Bukthi`);
  await expect(levels.nth(1).locator("tbody tr")).toHaveCount(9);
  const cut = await page
    .locator(".sheet > .panel")
    .evaluateAll((panels) =>
      panels.filter((one) => one.scrollWidth > one.clientWidth).map((one) => one.textContent),
    );
  expect(cut).toEqual([]);
});
