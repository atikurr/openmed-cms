import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const api = "http://localhost:5000/api/v1/admin/";
const destinations = ["services", "technologies", "market-access", "packages"];
async function capture(page, review, label) {
  await mkdir(review, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    await page.waitForFunction(
      (mode) => getComputedStyle(document.documentElement).colorScheme === mode,
      colorScheme,
    );
    for (const width of [320, 375, 390, 768, 1024, 1280, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "Overflow " + label + " " + width,
      );
      if (width === 1440 || width === 390)
        await page.screenshot({
          path: review + label + "-" + colorScheme + "-" + width + ".png",
          caret: "initial",
          fullPage: true,
        });
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
async function change(page, action) {
  await page.getByRole("button", { name: action, exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Confirm " + action.toLowerCase() })
    .click();
  await page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: action === "Publish" ? /^published$/ : /^draft$/ })
    .waitFor();
}
async function create(page, kind, review, approve) {
  await page.getByRole("link", { name: "Create draft" }).click();
  const editor = page.getByRole("textbox", { name: "Page content" });
  await editor.waitFor();
  await page.locator("form:visible").getByLabel("Title", { exact: true }).fill("Sample " + kind);
  await page.locator("form:visible").getByLabel("Slug", { exact: true }).fill("sample-" + kind);
  await page.locator("form:visible")
    .getByLabel("Description", { exact: true })
    .fill("Synthetic description");
  if (kind === "technologies") {
    await page.locator("form:visible").getByLabel("Application").fill("Sample application");
    await page.locator("form:visible")
      .getByLabel("Related services")
      .selectOption({ label: "Sample services" });
  }
  if (kind === "packages") {
    await page.locator("form:visible").getByLabel("Features").fill("Test feature");
    await page.locator("form:visible").getByLabel("Included modules").selectOption({
      label: "Sample market-access - A - Product Introduction",
    });
  }
  await editor.click();
  await page.keyboard.type("Synthetic content");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.waitForURL(/\/edit$/);
  await editor.getByText("Synthetic content").waitFor();
  await capture(page, review, kind + "-editor");
  await approve(page.url());
  // Approval changes the record version, so load it again before publishing.
  await page.reload();
  await editor.getByText("Synthetic content").waitFor();
  await change(page, "Publish");
  const url = page.url();
  await page.getByRole("link", { name: "Preview", exact: true }).click();
  await page.getByText("Private draft preview").waitFor();
  await page.getByText("Synthetic content", { exact: true }).waitFor();
  return url;
}
export async function verifyCatalog(
  page,
  origin,
  permissions,
  review,
  suite,
  approve,
) {
  const errors = [];
  page.on("response", (r) => {
    if (r.url().startsWith(api)) process.send("response " + r.status());
  });
  page.on("pageerror", () => errors.push("runtime"));
  page.on("console", (event) => {
    if (event.type() === "error") errors.push("console");
  });
  const read = permissions.includes("pages.read");
  const summary = await page.request.get(api + "dashboard/summary", {
    headers: { Origin: origin },
  });
  assert.equal(summary.status(), 200);
  assert.equal(
    Object.keys((await summary.json()).data.metrics).length,
    read ? 24 : 0,
  );
  const edits = [];
  const workflows = {
    services: destinations.slice(0, 2),
    programs: destinations.slice(2),
  };
  for (const kind of workflows[suite] ?? destinations) {
    process.send("catalog " + kind);
    const route = kind === "packages" ? "market-access/packages" : kind;
    const url = origin + "/admin/" + route;
    await page.goto(url, { timeout: 120000 });
    if (!read) {
      await page.getByRole("heading", { name: "Access denied" }).waitFor();
      assert.equal(
        (
          await page.request.get(api + "catalog/" + kind, {
            headers: { Origin: origin },
          })
        ).status(),
        403,
      );
      continue;
    }
    await page.getByRole("main").getByRole("heading", { level: 1 }).waitFor();
    const link = page.getByRole("link", { name: "Create draft" });
    if (!permissions.includes("pages.edit")) {
      assert.equal(await link.count(), 0);
      await page.goto(url + "/new");
      await page.getByRole("heading", { name: "Access denied" }).waitFor();
      continue;
    }
    await link.waitFor();
    if (workflows[suite]) {
      edits.push(await create(page, kind, review, approve));
      await page.goto(url);
      await page.getByRole("cell", { name: "Sample " + kind }).waitFor();
      const label = {
        services: "Services",
        technologies: "Technologies",
        "market-access": "Market Access",
        packages: "Packages",
      }[kind];
      await page
        .getByRole("link", {
          name: kind === "packages" ? /^Packages 1$/ : label,
          exact: true,
        })
        .filter({ hasText: /1$/ })
        .waitFor();
      await capture(page, review, kind);
    }
  }
  if (edits.length) {
    await page.goto(origin + "/admin/dashboard");
    await page.waitForFunction(
      (expected) =>
        [...document.querySelectorAll("article strong")].filter(
          (node) => node.textContent === "1",
        ).length === expected,
      suite === "services" ? 4 : 2,
    );
    await capture(page, review, "metrics-" + suite);
    for (const url of edits.reverse()) {
      await page.goto(url);
      await change(page, "Unpublish");
    }
  }
  assert.deepEqual(errors, []);
}
