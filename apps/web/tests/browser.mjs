import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";

import next from "next";
import { chromium } from "playwright-core";

import { checkPreferences, verifyThemes } from "./appearance.mjs";

const dev = !process.argv.includes("--production");
const directory = "../../.turbo/admin-review";
const host = "127.0.0.1";
const application = next({ dev, hostname: host });
const server = createServer(application.getRequestHandler());
let browser;

async function verifyWidth(page, width) {
  await page.setViewportSize({ width, height: 850 });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const mobile = width < 1024;
  const toggle = button(mobile ? "Open navigation" : "Collapse sidebar");
  await toggle.waitFor({ timeout: 8000 });
  assert.equal(await page.getByRole("main").count(), 1);
  assert.equal(
    await page.getByRole("navigation", { name: "Breadcrumb" }).count(),
    1,
  );
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  const box = await toggle.boundingBox();
  assert(box && box.width >= 44 && box.height >= 44);
  await toggle.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  assert(
    await toggle.evaluate(
      (node) =>
        node === document.activeElement &&
        getComputedStyle(node).outlineStyle !== "none",
    ),
  );
  await page.keyboard.press("Enter");
  if (mobile) {
    const dialog = page.getByRole("dialog");
    await dialog.waitFor({ timeout: 5000 });
    assert(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
    );
    await page.keyboard.press("Shift+Tab");
    assert(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
    );
    if (width === 390)
      await page.screenshot({
        caret: "initial",
        path: directory + "/drawer.png",
      });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("aria-label") ===
        "Open navigation",
    );
  } else {
    await button("Expand sidebar").waitFor({ timeout: 5000 });
    assert.equal(
      await page.locator("aside").evaluate((node) => node.offsetWidth),
      72,
    );
    await page.getByRole("link", { name: "Dashboard" }).focus();
    await page.getByRole("tooltip").waitFor();
    await page.keyboard.press("Escape");
    await button("Expand sidebar").click();
    assert.equal(
      await page.locator("aside").evaluate((node) => node.offsetWidth),
      256,
    );
    const menu = page.getByRole("navigation", { name: "Main navigation" });
    assert.equal(await menu.locator("a").count(), 1);
    assert.equal(await menu.locator('[aria-disabled="true"]').count(), 26);
    await menu.locator("summary").first().click();
    assert.equal(await menu.locator("a").isVisible(), false);
    await menu.locator("summary").first().click();
    assert(
      await menu.evaluate((node) => {
        node.scrollTop = node.scrollHeight;
        const scrolled = node.scrollTop > 0;
        node.scrollTop = 0;
        return scrolled;
      }),
    );
  }
  await page.mouse.move(0, 0);
  if (width === 1440 || width === 390)
    await page.screenshot({
      caret: "initial",
      path: directory + "/" + width + ".png",
    });
  console.log("PASS viewport", width);
}

try {
  await mkdir(directory, { recursive: true });
  await application.prepare();
  server.listen(0, host);
  await once(server, "listening");
  const origin = "http://" + host + ":" + server.address().port;
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  // A fresh Next build can compile the protected tree on first navigation.
  page.setDefaultNavigationTimeout(120000);
  const errors = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !message.text().startsWith("Failed to load resource:")
    )
      errors.push(message.text().slice(0, 180));
    if (
      message.type() === "warning" &&
      /hydration|did not match/i.test(message.text())
    )
      errors.push("hydration warning");
  });
  page.on("pageerror", (error) => errors.push(error.name));
  await page.goto(origin + "/admin/dashboard?next=https://foreign.test/");
  await page.waitForURL(origin + "/admin/login");
  assert.equal(
    await page.getByRole("heading", { name: "Dashboard" }).count(),
    0,
  );
  assert(
    await page
      .getByRole("button", { name: "Sign in", exact: true })
      .isDisabled(),
  );
  // Playwright's default caret hiding mutates both inputs during hydration.
  await page.evaluate(() => {
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (
          record.target.matches("input") &&
          record.target.style.caretColor === "transparent"
        ) {
          console.error("Login input style changed during capture");
        }
      }
    });
    observer.observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["style"],
    });
    window.addEventListener("pagehide", () => observer.disconnect(), {
      once: true,
    });
  });
  await page.screenshot({ caret: "initial", path: directory + "/login.png" });
  if (dev) await checkPreferences(page, directory);
  await page.goto(origin + "/wp-admin");
  await page.waitForURL(origin + "/admin/login");
  for (const path of ["forgot-password", "reset-password"]) {
    await page.goto(origin + "/admin/" + path);
    await page.getByText(/Password reset is unavailable/).waitFor();
    assert.equal(await page.locator("input").count(), 0);
    for (const colorScheme of ["dark", "light"]) {
      await page.emulateMedia({ colorScheme });
      await page.waitForFunction(
        (mode) =>
          getComputedStyle(document.documentElement).colorScheme === mode,
        colorScheme,
      );
    }
  }
  const preview = await page.goto(origin + "/design-preview");
  if (dev) {
    assert.equal(preview.status(), 200);
    await page.waitForFunction(() => document.fonts.status === "loaded");
    const appearance = page.getByRole("button", { name: "Appearance" });
    await appearance.click();
    await page.getByRole("menu").waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () => document.activeElement?.getAttribute("aria-label") === "Appearance",
    );
    for (const width of [320, 375, 390, 768, 1024, 1280, 1440, 1920, 2560]) {
      await verifyThemes(page, width, directory);
      for (const colorScheme of ["dark", "light"]) {
        await page.emulateMedia({ colorScheme });
        await verifyWidth(page, width);
      }
    }
    await page.getByRole("button", { name: "Preview options" }).click();
    await page.getByRole("menu").waitFor();
    await page.keyboard.press("Escape");
  } else {
    assert.equal(preview.status(), 404);
    assert.equal(await page.getByText("Design preview").count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log("PASS", dev ? "development" : "production", "route boundary");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
  await application.close();
}
// Next's development watcher may retain handles after the server closes.
process.exit(process.exitCode ?? 0);
