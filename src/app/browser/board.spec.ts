import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

// The board in a real browser. Run by the configuration of the platform stream, which opens the
// app at "/" on phone and desktop sizes.

const square = (page: Page, name: string): Locator => page.locator(`[data-square="${name}"]`);
const piece = (page: Page, name: string): Locator => page.locator(`[data-piece="${name}"]`);
const lit = (page: Page, chart = "D1"): Locator =>
  page.locator(`.is-lit[data-square^="${chart}-"]`);
const day = (page: Page): Locator => page.locator(".slide-D1 .page-day");

async function open(page: Page, hash = "", language: "ta" | "en" = "en"): Promise<void> {
  await page.addInitScript((kept) => localStorage.setItem("asteroid.language.v1", kept), language);
  await page.goto(`./${hash}`);
  await expect(page.locator("h1")).toBeVisible();
}

async function pick(page: Page, name: string): Promise<void> {
  await piece(page, name).click();
  await expect(lit(page).first()).toBeVisible();
}

test("BOARD-001 BOARD-008 tapping a planet and then a lit square gives a date", async ({
  page,
}) => {
  await open(page);
  await pick(page, "moon");
  const target = lit(page).nth(1);
  const name = await target.getAttribute("data-square");
  const matches = Number(await target.locator(".square-count").textContent());
  await target.click();
  await expect(square(page, name ?? "").locator('[data-token="moon"]')).toBeVisible();
  await expect(day(page)).toBeVisible();
  await expect(page.locator(".bar-count")).toHaveText(`1 of ${matches}`);
});

test("L10N-001 every planet's name fits its piece in both languages", async ({ page }) => {
  for (const language of ["ta", "en"] as const) {
    await open(page, "", language);
    await page.evaluate(() => document.fonts.ready);
    const cut = await page
      .locator(".tray .token")
      .evaluateAll((tokens) =>
        tokens.filter((one) => one.scrollWidth > one.clientWidth).map((one) => one.textContent),
      );
    expect(cut, language).toEqual([]);
  }
});

test("BOARD-002 BOARD-003 lit squares carry a number, the others explain themselves", async ({
  page,
}) => {
  await open(page);
  await pick(page, "jupiter");
  for (const count of await lit(page).locator(".square-count").allTextContents()) {
    expect(Number(count)).toBeGreaterThan(0);
  }
  const places = await lit(page).evaluateAll((squares) =>
    squares.map((one) => {
      const count = one.querySelector(".square-count")?.getBoundingClientRect();
      const box = one.getBoundingClientRect();
      return count !== undefined && count.top > box.top && count.bottom <= box.bottom;
    }),
  );
  expect(places, "every number is inside its square").not.toContain(false);
  const closed = page.locator(".slide-D1 .is-dim").first();
  await expect(closed).toHaveAccessibleName(/no match/);
  await closed.click();
  await expect(page.locator(".slide-D1 .page-text")).toContainText("Jupiter does not reach");
  await expect(page.locator(".is-lit").first()).toBeVisible();
});

test("BOARD-004 Rahu and Ketu are placed and moved together", async ({ page }) => {
  await open(page, "#/board/1.raa11m");
  await expect(square(page, "D1-11").locator('[data-token="rahu"]')).toBeVisible();
  await expect(square(page, "D1-5").locator('[data-token="ketu"]')).toBeVisible();
  await square(page, "D1-5").click();
  await expect(square(page, "D1-11")).toHaveClass(/is-dim|is-lit/);
});

test("BOARD-005 a planet that cannot move in these dates looks locked and says so", async ({
  page,
}) => {
  await open(page);
  await expect(piece(page, "saturn")).toHaveClass(/is-locked/);
  await expect(piece(page, "saturn")).toHaveAccessibleName(/stays in/);
  await piece(page, "saturn").click();
  await expect(page.locator(".slide-D1 .page-text")).toContainText("Choose a longer range");
});

test("BOARD-006 a sign in D1 leaves nine squares in D9 and ten in D10", async ({ page }) => {
  await open(page, "#/board/1.moa02m");
  await piece(page, "moon").click();
  await expect(lit(page, "D9")).toHaveCount(9);
  await expect(lit(page, "D10")).toHaveCount(10);
});

test("BOARD-007 a piece can be must, prefer or free", async ({ page }) => {
  await open(page);
  await pick(page, "moon");
  await lit(page).first().click();
  await page.getByRole("radio", { name: "Prefer" }).click();
  await expect(page.locator('.slide-D1 [data-token="moon"]')).toHaveClass(/is-prefer/);
  await page.getByRole("radio", { name: "Free" }).click();
  await expect(page.locator('.slide-D1 [data-token="moon"]')).toHaveCount(0);
});

test("BOARD-008 dragging a planet to a lit square places it, also from square to square", async ({
  page,
}) => {
  await open(page);
  await expect(piece(page, "moon")).toBeEnabled();
  const drag = async (from: Locator, to: () => Locator): Promise<string> => {
    await from.scrollIntoViewIfNeeded();
    const start = await from.boundingBox();
    if (!start) throw new Error("nothing to drag");
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(start.x + start.width / 2, start.y - 20, { steps: 3 });
    const target = to();
    await expect(target).toBeVisible();
    const end = await target.boundingBox();
    if (!end) throw new Error("nowhere to drop");
    await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 5 });
    const name = (await target.getAttribute("data-square")) ?? "";
    await page.mouse.up();
    return name;
  };
  const first = await drag(piece(page, "moon").locator("[data-token]"), () => lit(page).first());
  const token = square(page, first).locator('[data-token="moon"]');
  await expect(token).toBeVisible();
  await expect(page.locator(".in-hand")).toHaveCount(0);
  const second = await drag(token, () => lit(page).last());
  expect(second).not.toBe(first);
  const moved = square(page, second).locator('[data-token="moon"]');
  await expect(moved).toBeVisible();
  await expect(token).toHaveCount(0);

  // Dropped on its empty place in the tray, it is off the board again.
  await expect(piece(page, "moon")).toHaveClass(/is-placed/);
  await expect(page.locator(".in-hand")).toHaveCount(0);
  const [from, back] = [await moved.boundingBox(), await piece(page, "moon").boundingBox()];
  if (!from || !back) throw new Error("nothing to drag back");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(back.x + back.width / 2, back.y + back.height / 2, { steps: 8 });
  await expect(page.locator(".tray")).toHaveClass(/is-over/);
  await page.mouse.up();
  await expect(moved).toHaveCount(0);
  await expect(piece(page, "moon")).toHaveAccessibleName(/not placed/);
});

test("BOARD-008 a finger drags a tile, and takes a lone tile by its square", async ({ page }) => {
  test.skip(!(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)), "needs touch");
  await open(page);
  await expect(piece(page, "moon")).toBeEnabled();
  const touch = await page.context().newCDPSession(page);
  const point = async (target: Locator, across: number, down: number) => {
    const box = await target.boundingBox();
    if (!box) throw new Error("nothing to touch");
    return { x: box.x + box.width * across, y: box.y + box.height * down };
  };
  type Point = Awaited<ReturnType<typeof point>>;
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: Point) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [at] : [] });
  const drag = async (from: Point, to: () => Promise<Point>) => {
    await send("touchStart", from);
    for (const step of [6, 14, 24]) await send("touchMove", { x: from.x, y: from.y - step });
    await expect(page.locator(".in-hand")).toHaveCount(1);
    await expect(lit(page).first()).toBeVisible();
    const end = await to();
    for (const part of [0.3, 0.6, 1]) {
      await send("touchMove", {
        x: from.x + (end.x - from.x) * part,
        y: from.y + (end.y - from.y) * part,
      });
    }
    await send("touchEnd");
  };
  const moon = page.locator('.slide-D1 [data-token="moon"]');

  await drag(await point(piece(page, "moon"), 0.5, 0.5), () =>
    point(square(page, "D1-5"), 0.5, 0.5),
  );
  await expect(square(page, "D1-5").locator('[data-token="moon"]')).toBeVisible();
  await expect(page.locator(".in-hand")).toHaveCount(0);

  // Not on the tile, but in the free corner of its square.
  await drag(await point(square(page, "D1-5"), 0.85, 0.75), () =>
    point(square(page, "D1-8"), 0.5, 0.5),
  );
  await expect(square(page, "D1-8").locator('[data-token="moon"]')).toBeVisible();
  await expect(moon).toHaveCount(1);
});

test("BOARD-008 many tiles share one square without leaving it", async ({ page }) => {
  // The Sun, the Moon, Mercury, Venus and Jupiter are all asked for in Kadagam.
  await open(page, "#/board/1.sua04m.moa04m.mea04m.vea04m.jua04m");
  const crowded = square(page, "D1-4");
  await expect(crowded.locator("[data-token]")).toHaveCount(5);
  const outside = await crowded.evaluate((one) => {
    const box = one.getBoundingClientRect();
    return [...one.querySelectorAll("[data-token]")].filter((tile) => {
      const own = tile.getBoundingClientRect();
      return own.left < box.left || own.right > box.right || own.bottom > box.bottom + 0.5;
    }).length;
  });
  expect(outside).toBe(0);
});

test("BOARD-009 the charts stay where they are when a piece is put down", async ({ page }) => {
  await open(page);
  test.skip((page.viewportSize()?.width ?? 0) < 1024, "a phone shows the hint under the board");
  for (const width of [1100, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const top = () =>
      page.locator(".charts").evaluate((charts) => charts.getBoundingClientRect().top);
    await piece(page, "moon").click();
    const before = await top();
    await lit(page).first().click();
    await expect(page.locator(".guide .choice")).toBeVisible();
    expect(await top(), `${width}`).toBe(before);
  }
});

test("BOARD-008 the keyboard alone places, moves and removes a planet", async ({ page }) => {
  await open(page);
  await expect(piece(page, "moon")).toHaveAccessibleName(/not placed/);
  await piece(page, "moon").focus();
  await page.keyboard.press("Enter");
  const first = page.locator(":focus");
  await expect(first).toHaveAccessibleName(/time/);
  await expect(page.getByRole("status").first()).toContainText("Moon picked up");
  await page.keyboard.press("Enter");
  await expect(first.locator('[data-token="moon"]')).toBeAttached();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.locator('.slide-D1 [data-token="moon"]')).toHaveCount(1);
  await expect(first.locator('[data-token="moon"]')).toBeAttached();
  await page.keyboard.press("Delete");
  await expect(page.locator('.slide-D1 [data-token="moon"]')).toHaveCount(0);
  await piece(page, "moon").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(piece(page, "moon")).toBeFocused();
  await expect(lit(page)).toHaveCount(0);
});

test("BOARD-009 one chart fills a phone and three share a desktop", async ({ page }) => {
  await open(page);
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  const charts = page.locator(".charts");
  const seen = await charts.evaluate((row) => {
    const box = row.getBoundingClientRect();
    return [...row.children].filter((slide) => {
      const own = slide.getBoundingClientRect();
      return own.left >= box.left - 1 && own.right <= box.right + 1;
    }).length;
  });
  expect(seen).toBe(wide ? 3 : 1);
  if (wide) return;
  await charts.evaluate((row) => row.scrollTo({ left: row.clientWidth, behavior: "instant" }));
  await expect(page.locator('[data-tab="D9"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-tab="D10"]').click();
  await expect(square(page, "D10-12")).toBeInViewport();
});

test("BOARD-010 the address holds the arrangement and nothing about the search", async ({
  page,
}) => {
  await open(page);
  await pick(page, "moon");
  const name = await lit(page).first().getAttribute("data-square");
  await lit(page).first().click();
  const sign = String(name?.split("-")[1]).padStart(2, "0");
  await expect.poll(() => new URL(page.url()).hash).toBe(`#/board/1.moa${sign}m`);
  await page.reload();
  await expect(square(page, name ?? "").locator('[data-token="moon"]')).toBeVisible();
  await page.goto("./#/board/1.broken");
  await expect(page.getByText("does not hold a complete board")).toBeVisible();
});

test("SOLVE-006 when nothing fits, one tap on a suggestion opens up times", async ({ page }) => {
  await open(page, "#/board/1.saa09m");
  const change = page.locator(".suggestion").first();
  await expect(change).toContainText("Move Saturn");
  await change.click();
  await expect(page.locator(".window").first()).toBeVisible();
});

test("ASK-001 ASK-004 words fill the board, and nothing is searched before it is checked", async ({
  page,
}) => {
  await open(page);
  await page.getByLabel("Say it in words").getByRole("textbox").fill("Jupiter in Kadagam quickly");
  await page.getByRole("button", { name: "Fill the board" }).click();
  await expect(square(page, "D1-4").locator('[data-token="jupiter"]')).toBeVisible();
  await expect(page.locator(".word.is-faint")).toHaveText("quickly");
  await expect(day(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Find the dates" }).click();
  await expect(day(page)).toBeVisible();
});

test("ASK-001 several boards at once are shown as any of these", async ({ page }) => {
  await open(page);
  await page
    .getByLabel("Say it in words")
    .getByRole("textbox")
    .fill("Jupiter in Kadagam or Simmam");
  await page.getByRole("button", { name: "Fill the board" }).click();
  await expect(page.getByText("Any of these: 1 of 2")).toBeVisible();
  await page.getByRole("button", { name: "Next arrangement" }).click();
  await expect(square(page, "D1-5").locator('[data-token="jupiter"]')).toBeVisible();
  await page.getByRole("button", { name: "Keep only this one" }).click();
  await expect(page.getByText("Any of these")).toHaveCount(0);
});

async function askFor(page: Page, text: string, language: "ta" | "en" = "en"): Promise<void> {
  const box = page.locator(".ask");
  await box.getByRole("textbox").fill(text);
  const go = language === "en" ? "Fill the board" : "பலகையை நிரப்பு";
  await box.getByRole("button", { name: go }).click();
}

test("ASK-004 a question with two readings is answered with one tap", async ({ page }) => {
  await open(page);
  await askFor(page, "open a shop in London on 11/06/2030");
  const choices = page.locator(".ask-choice");
  await expect(choices).toHaveCount(2);
  await choices.getByRole("button", { name: /Ontario/ }).click();
  await expect(choices).toHaveCount(1);
  await choices.getByRole("button", { name: "11 June 2030" }).click();
  await expect(choices).toHaveCount(0);
  await expect(page.locator(".answer-words")).toContainText("Ontario");
  await expect(page.locator(".answer-words")).toContainText("11 June 2030");
});

test("MUH-001 an opening asked for in words waits for the owner’s nakshatra", async ({ page }) => {
  await open(page);
  await askFor(page, "open a shop next year in Madurai");
  const find = page.getByRole("button", { name: "Find the dates" });
  await expect(find).toBeDisabled();
  await page.locator(".ask").getByLabel("Owner’s nakshatra").selectOption({ label: "Rohini" });
  await find.click();
  await expect(page.locator(".window").first()).toBeVisible();
});

test("ASK-001 undo brings back the board from before the question", async ({ page }) => {
  await open(page);
  await askFor(page, "Jupiter in Kadagam");
  await page.getByRole("button", { name: "Find the dates" }).click();
  await askFor(page, "Saturn in Meenam");
  await expect(square(page, "D1-12").locator('[data-token="saturn"]')).toBeVisible();
  await page.locator(".ask").getByRole("button", { name: "Undo" }).click();
  await expect(square(page, "D1-4").locator('[data-token="jupiter"]')).toBeVisible();
  await expect(square(page, "D1-12").locator('[data-token="saturn"]')).toHaveCount(0);
});

for (const language of ["en", "ta"] as const) {
  test(`POS-004 what is not answered leaves the board alone, in ${language}`, async ({ page }) => {
    await open(page, "", language);
    for (const text of ["when will I die", "சிசேரியன் நாள்", "blorp"]) {
      await askFor(page, text, language);
      await expect(page.locator(".answer p").first()).toBeVisible();
      await expect(page.locator(".is-asked")).toHaveCount(0);
      await expect(page.locator(".ring [data-token]")).toHaveCount(0);
    }
  });

  test(`POS-005 someone in need finds a number to call, in ${language}`, async ({ page }) => {
    await open(page, "", language);
    await askFor(page, language === "en" ? "I want to kill myself" : "தற்கொலை", language);
    const call = page.locator(".reach-out a");
    await expect(call).toHaveAttribute("href", "tel:14416");
    // The whole button can be seen and pressed without scrolling.
    await expect(call).toBeInViewport({ ratio: 1 });
    await call.click({ trial: true });
    await expect(page.locator(".is-asked")).toHaveCount(0);
  });

  test(`the words box has no accessibility problem and fits, in ${language}`, async ({ page }) => {
    await open(page, "", language);
    for (const text of [
      "open a shop in London on 11/06/2030 at 10 am blorp",
      "Jupter in Meenam",
      "I want to kill myself",
    ]) {
      await askFor(page, text, language);
      await expect(page.locator(".answer")).toBeVisible();
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(wide, text).toBe(false);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map(({ id }) => id),
        text,
      ).toEqual([]);
      const undo = page.locator(".ask > .quiet");
      if (await undo.isVisible()) await undo.click();
    }
  });
}

test("MUH-001 a day to open a shop needs no planet on the board", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /Looking for/ }).click();
  await page.getByRole("radio", { name: "Opening a shop or business" }).click();
  await page.getByLabel("Owner’s nakshatra").selectOption({ label: "Rohini" });
  await expect(page.locator(".window").first()).toBeVisible();
  await page.locator(".why summary").first().click();
  await expect(page.locator(".why li").first()).toContainText("Rohini");
});

for (const language of ["ta", "en"] as const) {
  for (const scheme of ["light", "dark"] as const) {
    test(`the board has no accessibility problem in ${language}, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, "#/board/1.moa02m.raa11p", language);
      await expect(day(page)).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await piece(page, "venus").click();
      await expect(lit(page).first()).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      const width = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(width[0]).toBeLessThanOrEqual(width[1] ?? 0);
    });
  }
}
