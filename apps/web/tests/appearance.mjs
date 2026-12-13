import assert from "node:assert/strict";

async function checkScheme(page, expected) {
  await page.waitForFunction(
    (mode) => getComputedStyle(document.documentElement).colorScheme === mode,
    expected,
  );
}

async function choose(page, value) {
  const trigger = page.getByRole("button", { name: "Appearance", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const choice = page.getByRole("menuitemradio", {
    name: new RegExp("^" + value + "$", "i"),
  });
  await choice.waitFor();
  await choice.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "Appearance",
  );
  await page.locator('[data-appearance="' + value + '"]').waitFor();
}

export async function checkPreferences(page, directory) {
  await page.emulateMedia({ colorScheme: "light" });
  await checkScheme(page, "light");
  await page.waitForFunction(() => document.fonts.status === "loaded");
  await page.screenshot({
    caret: "initial",
    path: directory + "/login-light.png",
  });
  await choose(page, "dark");
  await checkScheme(page, "dark");
  await page.reload();
  await checkScheme(page, "dark");
  await page.screenshot({
    caret: "initial",
    path: directory + "/login-dark.png",
  });
  const second = await page.context().newPage();
  try {
    await second.goto(page.url());
    await checkScheme(second, "dark");
    await choose(page, "light");
    await checkScheme(second, "light");
    await choose(page, "system");
    await page.emulateMedia({ colorScheme: "dark" });
    await checkScheme(page, "dark");
    await second.evaluate(() =>
      localStorage.setItem("openmed.admin.appearance", "invalid"),
    );
    await page.reload();
    await checkScheme(page, "dark");
    await page.locator('[data-appearance="system"]').waitFor();
    await page.emulateMedia({ colorScheme: "light" });
    await checkScheme(page, "light");
  } finally {
    await second.close();
  }
}

export async function verifyThemes(page, width, directory) {
  await page.setViewportSize({ width, height: 850 });
  for (const mode of ["light", "dark", "system"]) {
    await choose(page, mode);
    await checkScheme(page, mode === "system" ? "light" : mode);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width === 1440 && mode === "dark") {
      const trigger = page.getByRole("button", { name: "Appearance" });
      await trigger.click();
      await page.getByRole("menuitemradio", { checked: true }).waitFor();
      await page.screenshot({
        caret: "initial",
        path: directory + "/appearance.png",
      });
      await page.keyboard.press("Escape");
    }
  }
}
