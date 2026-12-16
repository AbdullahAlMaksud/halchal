import { test, expect, type Page } from "@playwright/test";
import { sampleLog } from "../lib/sample";
async function openMenu(page: Page) {
  if (page.viewportSize()!.width <= 820)
    await page.getByRole("button", { name: "মেনু খুলুন" }).click();
}

async function toggleView(page: Page) {
  await page.getByRole("switch", { name: "ম্যাপ ভিউ" }).click();
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/markets/*", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/editions/*", async (route) => {
    const day = route.request().url().split("/").pop()!;
    const log = sampleLog(day);
    if (!log) return route.fulfill({ status: 404 });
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
  await expect(page).toHaveTitle(/^হালচাল - /);
  await expect(page.locator(".launch")).toHaveCount(0);
  await expect(page.locator(".operator")).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveText([
    "এক নজরে",
    "আবহাওয়া",
    "বাজারদর",
    "সব খবর",
  ]);
  for (const tag of ['meta[property="og:title"]', 'meta[name="twitter:title"]'])
    await expect(page.locator(tag)).toHaveAttribute("content", /^হালচাল - /);
  await expect(page.locator("[data-slot=tabs-list]")).toHaveCount(1);
  await expect(page.locator(".lead")).toBeVisible();
  await openMenu(page);
  await page.getByRole("combobox", { name: "সংস্করণ" }).click();
  await page.getByRole("option", { name: "বাংলাদেশ", exact: true }).click();
  await toggleView(page);
  const polygons = page.locator(".leaflet-district-boundaries-pane path");
  await expect(polygons).toHaveCount(64);
  await expect(page.locator(".map-zoom [data-slot=button]")).toHaveCount(2);
  await expect(page.locator(".legend-item")).toHaveCount(5);
  const negative = page
    .locator('.leaflet-district-boundaries-pane path[fill="#bd483c"]')
    .first();
  // Leaflet moves hovered paths to the front, so DOM order can change.
  await page.mouse.move(0, 0);
  await negative.dispatchEvent("mouseover");
  const hovered = page.locator(
    '.leaflet-district-boundaries-pane path[fill="#bd483c"][stroke-width="2"]',
  );
  await expect(hovered).toHaveCount(1);
  await hovered.dispatchEvent("click");
  await expect(page.locator(".story")).toHaveCount(1);
  await expect(page.locator(".clear")).toBeVisible();
  await page.locator(".story-trigger").click();
  await expect(page.locator(".evidence")).toContainText("স্কোর");
  await page.keyboard.press("Escape");
  await expect(page.locator(".story")).toHaveCount(7);
  await page.locator(".area-select [role=combobox]").click();
  await page.getByRole("option", { name: "জাতীয় ঘটনা" }).click();
  await expect(page.locator(".story")).toHaveCount(1);
  await page.locator(".clear").click();
  const download = page.waitForEvent("download");
  await page.locator(".share").click();
  expect((await download).suggestedFilename()).toMatch(
    /^halchal-.+-news-partial.png$/,
  );
  await expect(page.locator(".pick-date svg")).toHaveCount(0);
  await page.locator(".pick-date").hover();
  await expect(page.locator(".picker")).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page.locator(".picker")).not.toBeVisible();
  await expect(page.locator(".pick-date")).not.toBeFocused();
  await page.locator(".pick-date").click();
  await expect(page.getByRole("combobox", { name: "মাস বাছুন" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "বছর বাছুন" })).toBeVisible();
  const original = (await page
    .locator("button[data-selected-single=true]")
    .getAttribute("data-date"))!;
  const prev = new Date(Date.parse(original) - 86400000)
    .toISOString()
    .slice(0, 10);
  await page.locator('button[data-date="' + prev + '"]').click();
  await expect(page.locator(".picker")).not.toBeVisible();
  await expect(page.locator(".stage")).toHaveText("পূর্ণ দিনের সংস্করণ");
  await toggleView(page);
  await expect(page.locator(".brief")).toContainText("দিনশেষের প্রতিবেদন");
  await toggleView(page);
  await page.getByRole("button", { name: "প্রভাব ও সূত্র", exact: true }).click();
  await expect(page.locator(".impact-pie")).toBeVisible();
  for (const chart of [".impact-chart", ".day-graph"]) {
    await page.locator(chart + " .chart-head button").click();
    const screen = page.getByRole("dialog");
    await expect(screen).toBeVisible();

    await expect
      .poll(() =>
        screen.evaluate(
          (el) =>
            el.getBoundingClientRect().width === innerWidth &&
            el.getBoundingClientRect().height === innerHeight &&
            el.getBoundingClientRect().left === 0 &&
            el.getBoundingClientRect().top === 0,
        ),
      )
      .toBeTruthy();
    await page.keyboard.press("Escape");
    await expect(screen).toHaveCount(0);
  }
  await page.getByRole("radio", { name: /লাইন চার্ট/ }).click();
  await expect(page.locator(".impact-line .recharts-line-curve")).toBeVisible();
  await page.locator(".impact-chart .chart-head button").click();
  await expect(
    page.locator(".chart-screen .recharts-line-curve"),
  ).toBeVisible();
  await page.getByRole("button", { name: "পূর্ণ পর্দা বন্ধ করুন" }).click();
  await expect(page.locator(".chart-screen")).toHaveCount(0);
  await page.getByRole("radio", { name: /পাই চার্ট/ }).click();
  await expect(page.locator(".graph-bars li")).toHaveCount(9);
  await expect(page.locator(".publishers li")).toHaveCount(12);
  await page.getByText("প্রভাবের স্কোর কীভাবে পড়বেন").click();
  await expect(page.locator(".score-guide")).toContainText("৫/১০০");
  await page.getByRole("tab", { name: "আবহাওয়া", exact: true }).click();
  await expect(page.locator(".heat-caption")).toContainText("৮টি");
  await expect(page.locator(".station")).toHaveCount(8);
  await expect(polygons.first()).toHaveAttribute(
    "fill",
    /url\(#weather-field-/,
  );
  const field = page.locator("pattern image");
  const originalImage = await field.getAttribute("href");
  await page.locator(".weather-tools [role=combobox]").click();
  await page.getByRole("option", { name: "বৃষ্টিপাত" }).click();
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
  const cards = page.locator(".story");
  await expect(page.locator(".atlas-map")).toHaveCount(0);
  await expect(page.locator(".snapshot")).toContainText("৮টি বিশ্লেষিত ঘটনা");
  await page.getByRole("button", { name: "পরের খবর" }).click();
  await page.locator(".cover").click();
  await expect(page.getByRole("dialog")).toContainText("স্কোর");
  await page.keyboard.press("Escape");
  await toggleView(page);
  await expect(page.getByRole("switch", { name: "ম্যাপ ভিউ" })).toBeChecked();
  await expect(cards).toHaveCount(8);
  await openMenu(page);
  await page.getByRole("combobox", { name: "সংস্করণ" }).click();
  await page.getByRole("option", { name: "বাংলাদেশ", exact: true }).click();
  await expect(cards).toHaveCount(7);
  await openMenu(page);
  await page.getByRole("combobox", { name: "সংস্করণ" }).click();
  await page.getByRole("option", { name: "আন্তর্জাতিক", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(
    page.locator('.leaflet-district-boundaries-pane path[fill="#147655"]'),
  ).toHaveCount(2);
  await expect(cards).toContainText("জলবায়ু সম্মেলনে");
  await toggleView(page);
  await expect(page.locator(".lead")).toContainText("জলবায়ু সম্মেলনে");
  await openMenu(page);
  await page.getByRole("combobox", { name: "সংস্করণ" }).click();
  await page.getByRole("option", { name: "সব অঞ্চল", exact: true }).click();
  await openMenu(page);
  await page.getByRole("button", { name: "প্রোফাইল" }).click();
  await expect(page.getByRole("button", { name: "সাইন ইন" })).toBeVisible();
  await page.getByRole("button", { name: "সেটিংস" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "শুধু নেতিবাচক খবর" })
    .click();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator(".snapshot")).toContainText("২টি বিশ্লেষিত ঘটনা");
  await page.getByRole("button", { name: "শুধু নেতিবাচক খবর" }).click();
  await openMenu(page);
  await page.getByRole("button", { name: "ফিল্টার", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "স্বাস্থ্য" })
    .click();
  await page.getByRole("button", { name: "খবর দেখুন", exact: true }).click();
  await expect(page.locator(".cover")).toContainText("চিকিৎসাকেন্দ্রে");
  await page.locator(".active-filters button").click();
  await toggleView(page);
  await expect(cards).toHaveCount(8);
  for (const [i, n] of [8, 4, 2, 1, 1].entries()) {
    await page.locator(".chips button").nth(i).click();
    await expect(cards).toHaveCount(n);
  }
  await page.getByRole("tab", { name: "বাজারদর", exact: true }).click();
  await openMenu(page);
  await expect(page.locator(".masthead-right [role=combobox]")).toBeVisible();
  await expect(page.locator(".masthead-right .filter-control")).toBeVisible();
  if (page.viewportSize()!.width <= 820) await page.keyboard.press("Escape");
  await expect(page.locator(".masthead-left .pick-date")).toBeVisible();
  await page.locator("#markets [role=combobox]").click();
  await expect(page.getByRole("option")).toHaveCount(8);
  await page.keyboard.press("Escape");
  await expect(page.locator(".price-list li")).toHaveCount(0);
  await expect(page.locator(".price-note")).toContainText("দর পাওয়া যায়নি");
  await page.getByRole("tab", { name: "সব খবর", exact: true }).click();
  await page.getByRole("checkbox").click();
  await expect(page.locator(".report-link")).toHaveCount(1);
  await page.locator("#links .chips button").nth(1).click();
  await expect(page.locator(".report-link")).toHaveCount(0);
  await page.locator("#links .chips button").nth(4).click();
  await expect(page.locator(".report-link .impact-badge")).toContainText(
    "অনির্ধারিত",
  );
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
  await expect(page.locator(".cover")).toContainText("দেশের সংবাদ");
  await toggleView(page);
  await expect(page.locator(".recent a")).toHaveCount(2);
  await openMenu(page);
  await page.getByRole("combobox", { name: "সংস্করণ" }).click();
  await page.getByRole("option", { name: "বাংলাদেশ", exact: true }).click();
  await expect(page.locator(".recent a")).toHaveText(/দেশের সংবাদ/);
  await openMenu(page);
  await page.getByRole("combobox", { name: "সংস্করণ" }).click();
  await page.getByRole("option", { name: "আন্তর্জাতিক", exact: true }).click();
  await expect(page.locator(".recent a")).toHaveText(/বিশ্বের সংবাদ/);
  await expect(page.locator(".tally")).toContainText("০টি ঘটনা");
  await expect(page.locator(".story")).toHaveCount(0);
  await page.getByRole("button", { name: "প্রভাব ও সূত্র", exact: true }).click();
  const source = page
    .locator(".publishers li")
    .filter({ hasText: "ঢাকা পোস্ট" });
  await expect(source).not.toContainText("পোর্টাল ফিড · ১টি লিংক");
  await openMenu(page);
  await page.getByRole("combobox", { name: "সংস্করণ" }).click();
  await page.getByRole("option", { name: "সব অঞ্চল", exact: true }).click();
  await expect(source).toContainText("পোর্টাল ফিড · ১টি লিংক");
  await expect(source).toContainText("অপারেটরের সংযোজন · ১টি লিংক");
  await source.locator(".source-open").click();
  await expect(
    page.getByRole("combobox", { name: "সংবাদমাধ্যম" }),
  ).toContainText("ঢাকা পোস্ট");
});
test("only the reading pane scrolls on desktop in all four sections", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/");
  await openMenu(page);
  await page.getByRole("combobox", { name: "সংস্করণ" }).click();
  await page.getByRole("option", { name: "বাংলাদেশ", exact: true }).click();
  await toggleView(page);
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
    for (const name of ["এক নজরে", "বাজারদর", "আবহাওয়া", "সব খবর"]) {
      await page.getByRole("tab", { name, exact: true }).click();
      const before = await page.locator(".map-card").boundingBox();
      await feed.hover();
      await page.mouse.wheel(0, 1200);
      if (name === "এক নজরে")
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
  await toggleView(page);
  await page.getByRole("tab", { name: "এক নজরে", exact: true }).click();
  await expect(page.locator(".snapshot")).toContainText("৭টি বিশ্লেষিত ঘটনা");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight === innerHeight,
    ),
  ).toBeTruthy();
});

test("logo fills the initial viewport, respects motion preferences and never reappears on tab changes", async ({
  page,
}) => {
  for (const mode of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion: mode });
    let resolve!: () => void;
    const gate = new Promise<void>((done) => {
      resolve = done;
    });
    await page.route(
      "**/api/editions/*",
      async (route) => {
        await gate;
        await route.fallback();
      },
      { times: 1 },
    );
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const splash = page.locator(".launch");
    await expect(splash).toBeVisible();
    await expect(splash.locator("img")).toHaveAttribute("src", "/halchal.svg");
    await expect(splash.locator("img")).toHaveCSS(
      "animation-name",
      mode === "reduce" ? "none" : "brand-reveal",
    );
    expect(await splash.boundingBox()).toEqual({
      x: 0,
      y: 0,
      ...page.viewportSize(),
    });
    resolve();
    await expect(splash).toHaveCount(0);
    await page.getByRole("tab", { name: "সব খবর" }).click();
    await expect(page.locator(".launch")).toHaveCount(0);
  }
});
test("retail summary is distinct from available and missing city reports", async ({
  page,
}) => {
  await page.route("**/api/editions/*", async (route) => {
    const day = route.request().url().split("/").pop()!;
    const log = sampleLog(day)!;
    const egg = {
      day,
      product: "egg",
      market: "পোর্টালের খুচরা দর",
      unit: "পিস",
      min: 10.5,
      max: 11.375,
      official: true,
      provider: "moa" as const,
      source:
        "https://moa-services.com/market-directory/market-daily-price-report",
      agency: "কৃষি বিপণন অধিদপ্তর",
      originalUnit: "৪ পিছ",
      original: [42, 45.5] as [number, number],
    };
    log.prices = [
      { ...egg, city: "portal" },
      {
        ...egg,
        city: "sylhet",
        market: "সিলেট সদর বাজার",
        min: 11,
        max: 12,
        original: [44, 48],
      },
    ];
    await route.fulfill({ json: log });
  });
  await page.goto("/#markets");
  const panel = page.locator("#markets");
  await expect(panel.locator(".price-list strong")).toHaveText("৳১০.৫–১১.৩৭৫");
  await expect(panel).toContainText("কোনো নির্দিষ্ট শহরের নয়");
  await panel.locator(".city-prices button").click();
  await expect(panel.locator(".price-list strong")).toHaveText("৳১১–১২");
  await expect(panel).toContainText("সিলেট সদর বাজার");
  await panel.getByRole("combobox").click();
  await page.getByRole("option", { name: "ঢাকা", exact: true }).click();
  await expect(panel.locator(".price-list strong")).toHaveCount(0);
  await expect(panel.locator(".price-note")).toContainText("দর পাওয়া যায়নি");
});

test("the overview aligns the brief, displays serif digits and spans latest news across both columns", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.locator(".front .brief li")).toHaveCount(6, {
    timeout: 12000,
  });
  await expect(page.locator(".latest")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const stats = page.locator(".metrics strong").first();
  await expect(stats).toHaveCSS("font-family", /Noto Serif Bengali/);
  expect(
    await stats.evaluate(
      async (el) =>
        (
          await document.fonts.load(
            getComputedStyle(el).font,
            "০১২৩৪৫৬৭৮৯0123456789",
          )
        ).length,
    ),
  ).toBeGreaterThan(0);
  await expect(page.locator(".front .panel").first()).toHaveCSS(
    "border-top-width",
    "0px",
  );
  await expect(page.locator(".cover .art")).toHaveCSS("filter", "none");
  const box = async (selector: string) =>
    (await page.locator(selector).boundingBox())!;
  for (const selector of [".masthead .brand", ".navigation"]) {
    const { x, width } = await box(selector);
    expect(x + width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0);
  }
  const date = await box(".masthead-left .pick-date");
  const logo = await box(".masthead .brand");
  if (info.project.name === "desktop") {
    const edition = await box(".edition-area [role=combobox]");
    const views = await box(".edition-area [role=switch]");
    expect(edition.x + edition.width).toBeLessThanOrEqual(views.x);
    expect(edition.y + edition.height / 2).toBeCloseTo(
      views.y + views.height / 2,
      0,
    );
    const profile = await box(".profile-trigger");
    const filter = await box(".filter-control");
    const search = await box(".nav-search");
    expect(views.x + views.width).toBeLessThan(filter.x);
    expect(filter.x + filter.width).toBeLessThanOrEqual(search.x);
    expect(search.x + search.width).toBeLessThanOrEqual(profile.x);
    for (const control of [filter, search, profile]) {
      expect(control.y + control.height / 2).toBeCloseTo(
        views.y + views.height / 2,
        0,
      );
    }
    expect(date.x + date.width).toBeLessThan(logo.x);
    expect(logo.x + logo.width).toBeLessThan(edition.x);
  } else {
    const tabs = await box(".navigation");
    const view = await box(".mobile-tools [role=switch]");
    const search = await box(".mobile-tools button:last-child");
    const menu = await box(".sidebar-trigger");
    expect(view.x + view.width).toBeLessThanOrEqual(search.x);
    expect(search.x + search.width).toBeLessThan(logo.x);
    expect(menu.x).toBeGreaterThan(logo.x + logo.width);
    expect(date.x + date.width / 2).toBeCloseTo(
      page.viewportSize()!.width / 2,
      0,
    );
    expect(logo.y + logo.height).toBeLessThanOrEqual(date.y);
    expect(date.y + date.height).toBeLessThanOrEqual(tabs.y);
    await expect(page.locator(".masthead-right")).toBeHidden();
    await openMenu(page);
    const sidebar = page.getByRole("dialog", { name: "মেনু", exact: true });
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole("combobox")).toBeVisible();
    await expect(sidebar.getByRole("switch")).toBeVisible();
    await expect(sidebar.getByText("ফিল্টার", { exact: true })).toBeVisible();
    await sidebar.getByRole("button", { name: "মেনু বন্ধ করুন" }).click();
    await expect(sidebar).toHaveCount(0);
  }
  const iso = await page.locator(".pick-date time").getAttribute("datetime");
  await expect(page.locator(".pick-date .weekday")).toHaveText(
    new Date(iso + "T12:00:00+06:00").toLocaleDateString("bn-BD", {
      weekday: "long",
      timeZone: "Asia/Dhaka",
    }),
  );
  await expect(page.locator(".masthead-left button")).toHaveCount(1);
  await expect(page.locator(".date-tools button").first()).toHaveCSS(
    "border-width",
    "0px",
  );
  expect((await box(".latest")).width).toBeCloseTo(
    (await box(".front")).width,
    0,
  );
  if (info.project.name === "desktop") {
    const left = await box(".front-feed"),
      right = await box(".front aside");
    expect(left.y + left.height).toBeCloseTo(right.y + right.height, 0);
  }
  await page.getByRole("button", { name: "প্রভাব ও সূত্র", exact: true }).click();
  await expect(page.locator(".impact-chart")).toBeVisible();
  await page.getByRole("tab", { name: "এক নজরে" }).click();
  await expect(page.locator(".snapshot")).toBeVisible();
});

test("search focuses the archive and the sidebar closes on desktop resize", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.locator(".launch")).toHaveCount(0);
  await page.getByRole("button", { name: "খবর খুঁজুন" }).click();
  await expect(page.locator("#links input[type=search]")).toBeFocused();
  await expect(page.locator(".mobile-sidebar")).toHaveCount(0);
  if (info.project.name === "mobile") {
    await openMenu(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "মেনু খুলুন" })).toBeFocused();
    await openMenu(page);
    await page.setViewportSize({ width: 1024, height: 720 });
    await expect(page.locator(".mobile-sidebar")).toHaveCount(0);
    await expect(
      page.locator(".masthead-right .profile-trigger"),
    ).toBeVisible();
  }
});

test("all accent colors work in both themes and survive a reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".launch")).toHaveCount(0);
  const root = page.locator("html");
  const dialog = page.getByRole("dialog", { name: "সেটিংস" });
  const openSettings = async () => {
    await openMenu(page);
    await page.getByRole("button", { name: "প্রোফাইল" }).click();
    await page.getByRole("button", { name: "সেটিংস" }).click();
    await expect(dialog).toBeVisible();
  };
  await openSettings();
  const palette = dialog.locator(".palette");
  const choices = palette.getByRole("button");
  await expect(choices).toHaveCount(8);
  for (const mode of ["আলো", "অন্ধকার"]) {
    await dialog.getByRole("button", { name: mode, exact: true }).click();
    const colors = new Set<string>();
    for (const choice of await choices.all()) {
      await choice.click();
      await expect(choice).toHaveAttribute("aria-pressed", "true");
      const swatch = await choice
        .locator("i")
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      await expect(page.locator(".navigation [aria-selected=true]")).toHaveCSS(
        "color",
        swatch,
      );
      colors.add(swatch);
    }
    expect(colors.size).toBe(8);
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await page.reload();
  await expect(root).toHaveAttribute("data-palette", "orange");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".launch")).toHaveCount(0);
  await openSettings();
  await dialog.locator(".reset-reader").click();
  await expect(root).toHaveAttribute("data-palette", "red");
  await expect(root).toHaveAttribute("data-theme", "light");
});

test("unpublished market days use dated, city-specific reports", async ({
  page,
}) => {
  await page.route("**/api/markets/*", async (route) => {
    const date = Date.parse(route.request().url().split("/").pop()!);
    const quote = {
      product: "rice",
      unit: "কেজি",
      market: "খুচরা দর",
      official: true,
      source: "https://example.org/market",
    };
    await route.fulfill({
      json: [
        {
          ...quote,
          city: "portal",
          day: new Date(date - 86400000).toISOString().slice(0, 10),
          min: 56,
          max: 60,
        },
        {
          ...quote,
          city: "dhaka",
          day: new Date(date - 172800000).toISOString().slice(0, 10),
          min: 59,
          max: 62,
        },
      ],
    });
  });
  await page.goto("/#markets");
  await expect(page.locator(".price-list strong")).toHaveText("৳৫৬–৬০");
  const firstDay = await page.locator(".rate-date strong").innerText();
  await expect(page.locator(".price-note")).toContainText(firstDay);
  await page.locator(".city-prices button").click();
  await expect(page.locator(".price-list strong")).toHaveText("৳৫৯–৬২");
  await expect(page.locator(".rate-date strong")).not.toHaveText(firstDay);
});
