import { test, expect } from "@playwright/test";
import { sampleLog } from "../lib/sample";
test.beforeEach(async ({ page }) => {
  await page.route("**/api/editions/*", async (route) => {
    const day = route.request().url().split("/").pop()!;
    const log = sampleLog(day);
    if (!log) return route.fulfill({ status: 404 });
    log.events.push({
      ...log.events[0],
      id: "tokyo",
      national: false,
      district: null,
      countries: ["JP", "KR"],
      point: null,
      title: "দুই দেশে রেলসেবা চালু",
    });
    log.articleLinks = [
      {
        url: "https://example.org/test",
        title: "বাজারে আজ",
        publisher: "পরীক্ষা",
      },
    ];
    await route.fulfill({ json: log });
  });
});

test("district selection, score, sources, calendar, weather and share", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page).toHaveTitle(/হালচাল/);
  await expect(page.locator(".operator")).toHaveCount(0);
  if (page.viewportSize()!.width <= 900)
    await page.locator(".toggle-map").click();
  const polygons = page.locator(".leaflet-district-boundaries-pane path");
  await expect(polygons).toHaveCount(64);
  await expect(page.locator(".legend-item")).toHaveCount(5);
  const negative = page
    .locator('.leaflet-district-boundaries-pane path[fill="#bd483c"]')
    .first();
  await negative.dispatchEvent("mouseover");
  await expect(polygons.last()).toHaveAttribute("stroke-width", "2");
  await polygons.last().dispatchEvent("click");
  await expect(page.locator(".story")).toHaveCount(1);
  await expect(page.locator(".clear")).toBeVisible();
  await page.locator(".story summary").click();
  await expect(page.locator(".evidence")).toContainText("স্কোর");
  await page.keyboard.press("Escape");
  await expect(page.locator(".story")).toHaveCount(7);
  await page.locator(".area-select select").selectOption("national");
  await expect(page.locator(".story")).toHaveCount(1);
  await page.locator(".clear").click();
  const download = page.waitForEvent("download");
  await page.locator(".share").click();
  expect((await download).suggestedFilename()).toMatch(
    /^halchal-.+-news-partial.png$/,
  );
  await page.locator(".pick-date").click();
  const original = (await page
    .locator("button[data-selected-single=true]")
    .getAttribute("data-date"))!;
  const prev = new Date(Date.parse(original) - 86400000)
    .toISOString()
    .slice(0, 10);
  await page.locator('button[data-date="' + prev + '"]').click();
  await expect(page.locator(".picker")).not.toBeVisible();
  await expect(page.locator(".stage")).toHaveText("পূর্ণ দিনের সংস্করণ");
  await page.getByRole("button", { name: "বিশ্লেষণ", exact: true }).click();
  await expect(page.locator(".impact-pie")).toBeVisible();
  await page.getByRole("button", { name: /লাইন চার্ট/ }).click();
  await expect(page.locator(".impact-line polyline")).toBeVisible();
  await page.getByRole("button", { name: /পাই চার্ট/ }).click();
  await expect(page.locator(".graph-bars li")).toHaveCount(9);
  await expect(page.locator(".publishers li")).toHaveCount(12);
  await page.getByText("প্রভাবের স্কোর কীভাবে পড়বেন").click();
  await expect(page.locator(".score-guide")).toContainText("৫/১০০");
  await page.getByRole("button", { name: "আবহাওয়া", exact: true }).click();
  await expect(page.locator(".heat-caption")).toContainText("৮টি");
  await expect(page.locator(".station")).toHaveCount(8);
  await expect(polygons.first()).toHaveAttribute(
    "fill",
    /url\(#weather-field-/,
  );
  const field = page.locator("pattern image");
  const originalImage = await field.getAttribute("href");
  await page.locator(".weather-tools select").selectOption("rain");
  await expect(field).not.toHaveAttribute("href", originalImage!);
  await expect(page.locator(".weather-scale")).toContainText("মিমি");
  const weather = page.waitForEvent("download");
  await page.locator(".share").click();
  expect((await weather).suggestedFilename()).toContain(
    prev + "-weather-full.png",
  );
  await page.goto("/?day=2000-01-01");
  await expect(page.locator(".empty")).toContainText("তথ্য এখনও");
  expect(errors).toEqual([]);
});
test("day archive, both maps, filters and price coverage", async ({ page }) => {
  await page.goto("/");
  const toggle = page.locator(".toggle-map");
  const mobile = page.viewportSize()!.width <= 900;
  const cards = page.locator(".story");
  await expect(cards).toHaveCount(mobile ? 8 : 7);
  if (mobile) {
    await expect(page.locator(".atlas-map")).toHaveCount(0);
    await toggle.click();
  }
  await expect(cards).toHaveCount(7);
  await page.getByRole("button", { name: "বিশ্ব", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(
    page.locator('.leaflet-district-boundaries-pane path[fill="#147655"]'),
  ).toHaveCount(2);
  await expect(cards).toContainText("দুই দেশে রেলসেবা");
  await toggle.click();
  await expect(cards).toHaveCount(8);
  for (const [i, n] of [8, 4, 2, 1, 1].entries()) {
    await page.locator(".chips button").nth(i).click();
    await expect(cards).toHaveCount(n);
  }
  await page.getByRole("button", { name: "বাজারদর", exact: true }).click();
  await expect(page.locator("#markets option")).toHaveCount(8);
  await expect(page.locator(".price-list li")).toHaveCount(12);
  await page.getByRole("button", { name: "সব সংবাদ", exact: true }).click();
  await page.locator("#links input[type=checkbox]").check();
  await expect(page.locator(".report-link")).toHaveCount(1);
  expect(
    await page
      .locator("body")
      .evaluate((el) => el.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
});
test("unlinked reports remain readable before event confirmation", async ({
  page,
}) => {
  await page.route("**/api/editions/*", async (route) => {
    const day = route.request().url().split("/").pop()!;
    const log = sampleLog(day)!;
    log.events = [];
    log.articleLinks = [
      {
        url: "https://example.org/national/report",
        publisher: "ঢাকা পোস্ট",
        channel: "feed",
        title: "দেশের সংবাদ",
      },
      {
        url: "https://example.org/world/report",
        publisher: "ঢাকা পোস্ট",
        channel: "operator",
        title: "বিশ্বের সংবাদ",
      },
    ];
    await route.fulfill({ json: log });
  });
  await page.goto("/");
  const mobile = page.viewportSize()!.width <= 900;
  await expect(page.locator(".recent a")).toHaveCount(mobile ? 2 : 1);
  if (mobile) await page.locator(".toggle-map").click();
  await expect(page.locator(".recent a")).toHaveText(/দেশের সংবাদ/);
  await page.getByRole("button", { name: "বিশ্ব", exact: true }).click();
  await expect(page.locator(".recent a")).toHaveText(/বিশ্বের সংবাদ/);
  await expect(page.locator(".tally")).toContainText("০টি ঘটনা");
  await expect(page.locator(".story")).toHaveCount(0);
  await page.getByRole("button", { name: "বিশ্লেষণ", exact: true }).click();
  const source = page
    .locator(".publishers li")
    .filter({ hasText: "ঢাকা পোস্ট" });
  await expect(source).toContainText("পোর্টাল ফিড · ১টি লিংক");
  await expect(source).toContainText("অপারেটরের সংযোজন · ১টি লিংক");
  await source.locator(".source-open").click();
  await expect(page.getByLabel("সংবাদমাধ্যম", { exact: true })).toHaveValue(
    "ঢাকা পোস্ট",
  );
});
test("only the reading pane scrolls on desktop in all five sections", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/");
  await expect(page.locator(".story")).toHaveCount(7);
  const feed = page.locator(".feed");
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1024, 600],
    [912, 540],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".atlas-map")).toBeVisible();
    for (const name of [
      "দিনের খবর",
      "বাজারদর",
      "আবহাওয়া",
      "বিশ্লেষণ",
      "সব সংবাদ",
    ]) {
      await page.getByRole("button", { name, exact: true }).click();
      const before = await page.locator(".map-card").boundingBox();
      await feed.hover();
      await page.mouse.wheel(0, 1200);
      if (name === "দিনের খবর")
        await expect
          .poll(() => feed.evaluate((el) => el.scrollTop))
          .toBeGreaterThan(0);
      expect(await page.locator(".map-card").boundingBox()).toEqual(before);
      expect(
        await page.evaluate(() => [
          scrollY,
          document.documentElement.scrollHeight - innerHeight,
          document.documentElement.scrollWidth - innerWidth,
        ]),
      ).toEqual([0, 0, 0]);
      await expect
        .poll(
          () =>
            feed.evaluate((el) => ({
              overflow: Math.max(0, el.scrollWidth - el.clientWidth - 1),
              culprits: [...el.querySelectorAll("*")]
                .filter(
                  (child) =>
                    child.getBoundingClientRect().right >
                    el.getBoundingClientRect().right + 1,
                )
                .map((child) => child.className)
                .slice(0, 4),
            })),
          { message: name + " at " + width },
        )
        .toEqual({ overflow: 0, culprits: [] });
    }
  }
  await page.getByRole("button", { name: "পূর্ণ পর্দা", exact: true }).click();
  await expect(page.locator(".map-card")).toHaveCSS("height", "540px");
  await page.keyboard.press("Escape");
  await expect(feed).toBeVisible();
  await page.locator(".toggle-map").click();
  await page.getByRole("button", { name: "দিনের খবর", exact: true }).click();
  await expect(page.locator(".story")).toHaveCount(8);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight === innerHeight,
    ),
  ).toBeTruthy();
});
