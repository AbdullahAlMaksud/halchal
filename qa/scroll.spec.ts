import { test, expect } from "@playwright/test";
import { sampleLog } from "../lib/sample";

// Chromium otherwise hides even styled scrollbars in headless mode.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

test.beforeEach(async ({ page }, info) => {
  await page.setViewportSize(
    info.project.name === "mobile"
      ? { width: 390, height: 710 }
      : { width: 1160, height: 764 },
  );
  await page.route("**/api/editions/*", (route) => {
    const day = route.request().url().split("/").pop()!;
    return route.fulfill({ json: sampleLog(day) });
  });
  await page.goto("/");
  await expect(page.locator(".launch")).toHaveCount(0);
  await expect(page.locator(".snapshot")).toBeVisible();
});

test("Lenis smooths the news feed and settings independently", async ({
  page,
}, info) => {
  const mobile = info.project.name === "mobile";
  const root = page.locator("html");
  const feed = mobile ? root : page.locator(".feed");
  await expect(root).toHaveClass(/\blenis\b/);
  const top = () => feed.evaluate((el) => el.scrollTop);
  await page.mouse.move(200, 480);
  await page.mouse.wheel(0, 260);
  await expect.poll(top).toBeGreaterThan(0);
  await expect(feed).toHaveClass(/\blenis\b/);
  await expect.poll(top).toBe(260);
  await page.mouse.wheel(0, -360);
  await expect.poll(top).toBe(0);

  if (mobile) await page.getByRole("button", { name: "মেনু খুলুন" }).click();
  await page.getByRole("button", { name: "প্রোফাইল" }).click();
  await page.getByRole("button", { name: "সেটিংস" }).click();
  const dialog = page.getByRole("dialog", { name: "সেটিংস" });
  await expect(dialog).toBeVisible();
  await page.screenshot({
    path: info.outputPath("settings-scroll.png"),
    animations: "disabled",
  });
  const bar = await dialog.evaluate((el) => ({
    width: getComputedStyle(el, "::-webkit-scrollbar").width,
    color: getComputedStyle(el, "::-webkit-scrollbar-thumb").backgroundColor,
    room: el.scrollHeight - el.clientHeight,
  }));
  expect(bar.width).toBe("9px");
  expect(bar.color).not.toBe("rgba(0, 0, 0, 0)");
  expect(bar.room).toBeGreaterThan(0);
  await dialog.hover();
  await page.mouse.wheel(0, 950);
  await expect(dialog).toHaveClass(/\blenis\b/);
  await expect
    .poll(() =>
      dialog.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop),
    )
    .toBeLessThan(2);
  await page.mouse.wheel(0, 360);
  await expect(page.locator(".reset-reader")).toBeInViewport();
  expect(await top()).toBe(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.mouse.move(200, 480);
  await page.mouse.wheel(0, 480);
  await expect.poll(top).toBeGreaterThan(0);
  if (!mobile) {
    await page.getByRole("tab", { name: "সব খবর" }).click();
    await expect(page.locator("#links")).toBeVisible();
    await expect.poll(top).toBe(0);
  }
});

test("reduced motion switches back to native scrolling without a reload", async ({
  page,
}, info) => {
  const root = page.locator("html");
  const feed = info.project.name === "mobile" ? root : page.locator(".feed");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(root).not.toHaveClass(/\blenis\b/);
  await page.mouse.move(200, 480);
  await page.mouse.wheel(0, 280);
  await expect
    .poll(() => feed.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(root).toHaveClass(/\blenis\b/);
});
