
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { workspaceNavigation } from "../src/components/admin/navigation.ts";

import { verifyPages } from "./pages.mjs";
import { verifyCatalog } from "./catalog.mjs";

export const review = fileURLToPath(
  new URL("../../../.turbo/admin-review/", import.meta.url),
);

async function dashboardImages(page) {
  await mkdir(review, { recursive: true });
  assert.equal(new URL(page.url()).pathname, "/admin/dashboard");

  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);

      const device = width === 390 ? "mobile" : "desktop";

      await page.screenshot({
        caret: "initial",
        path: review + device + "-" + colorScheme + ".png",
        fullPage: true,
      });
    }
  }
}

export async function verifyProfile(page, slug) {
  const main = page.getByRole("main");

  const assigned = main.getByRole("region", {
    name: "Assigned roles",
    exact: true,
  });

  const role = assigned
    .getByRole("paragraph")
    .and(assigned.getByText(slug, { exact: true }));

  await role.waitFor({ state: "visible" });

  assert.equal(await role.count(), 1);

  const permissions = main.getByRole("region", {
    name: "Effective permissions",
    exact: true,
  });

  await permissions.getByRole("list").waitFor({ state: "visible" });

  return permissions.getByRole("listitem").allTextContents();
}

// A creator cannot approve their own draft, so a second admin does it.
async function approveAsAdministrator(browser, fixtures, origin, editUrl) {
  const { token } = fixtures.find(
    (item) => item.slug === "administrator",
  );

  const context = await browser.newContext({
    reducedMotion: "reduce",
  });

  try {
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());

      return [origin, "http://localhost:5000"].includes(url.origin)
        ? route.fallback()
        : route.abort();
    });

    await context.addCookies([
      {
        name: "openmed_dev_session",
        value: token,
        url: origin,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);

    const page = await context.newPage();

    page.on("response", (response) => {
      if (response.url().startsWith("http://localhost:5000/")) {
        process.send("approver response " + response.status());
      }
    });

    await page.goto(
      editUrl.replace(/\/edit$/, "/preview?review=1"),
      { timeout: 120000 },
    );

    await page
      .getByRole("button", { name: "Approve", exact: true })
      .click();

    await page
      .getByRole("button", { name: "Confirm approval" })
      .click();

    await page.getByText("Approved", { exact: true }).waitFor();
  } finally {
    await context.close();
  }
}

export async function verifyRoles(
  browser,
  fixtures,
  origin,
  checkPages,
  catalog = false,
) {
  assert.equal(fixtures.length, 6);

  for (const { slug, token, expected } of fixtures) {
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });

    try {
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());

        return [origin, "http://localhost:5000"].includes(url.origin)
          ? route.fallback()
          : route.abort();
      });

      await context.addCookies([
        {
          name: "openmed_dev_session",
          value: token,
          url: origin,
          httpOnly: true,
          sameSite: "Lax",
        },
      ]);

      const page = await context.newPage();

      if (catalog) {
        const reader = expected.includes("pages.read");

        if (catalog === "roles" && !reader) continue;
        if (catalog === "restricted" && reader) continue;

        if (
          ["programs", "services"].includes(catalog) &&
          slug !== "super-admin"
        ) {
          continue;
        }

        await verifyCatalog(
          page,
          origin,
          expected,
          review,
          catalog,
          (url) =>
            approveAsAdministrator(
              browser,
              fixtures,
              origin,
              url,
            ),
        );

        // Run denied Pages checks in the same isolated shard
        // as denied catalog reads.
        if (catalog === "restricted") {
          await verifyPages(
            page,
            origin,
            slug,
            expected,
            review,
          );

          process.send("pages access verified " + slug);
        }

        process.send("catalog verified " + slug);
        continue;
      }

      if (checkPages) {
        if (!expected.includes("pages.read")) continue;

        if (slug !== "super-admin") {
          await verifyPages(
            page,
            origin,
            slug,
            expected,
            review,
          );
        }

        process.send("pages access verified " + slug);
        continue;
      }

      await page.goto(origin + "/admin/profile");

      const actual = await verifyProfile(page, slug);

      assert.deepEqual(actual.sort(), [...expected].sort());

      await page.goto(origin + "/admin/dashboard");

      await page
        .getByRole("heading", {
          name: "Dashboard",
          exact: true,
        })
        .waitFor();

      const nav = page.locator("aside nav");

      const labels = await nav
        .locator("li [aria-label]")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("aria-label")),
        );

      const items = workspaceNavigation(expected).flatMap(
        (group) => group.items,
      );

      assert.deepEqual(
        labels,
        items.map(
          (item) =>
            item.label + (item.href ? "" : " — unavailable"),
        ),
      );

      const pages = Number(expected.includes("pages.read"));

      assert.equal(
        await nav.locator('a[href="/admin/pages"]').count(),
        pages,
      );

      assert.equal(
        await nav
          .locator(
            'a[href="/admin/dashboard"],a[href="/admin/security"]',
          )
          .count(),
        2,
      );

      assert.equal(
        await nav.locator("a").count(),
        2 + 7 * pages,
      );

      const reporting = await page
        .getByText("Reporting unavailable", { exact: true })
        .count();

      const reports =
        1 +
        Number(expected.includes("pages.read")) +
        2 * Number(expected.includes("leads.read")) +
        Number(expected.includes("campaigns.manage"));

      assert.equal(reporting, reports);

      const restricted = await page
        .getByText("Access restricted", { exact: true })
        .count();

      const allowedCounts = {
        "super-admin": 9,
        administrator: 7,
        "content-editor": 6,
        "seo-manager": 5,
        "sales-manager": 2,
        "support-agent": 2,
      };

      assert.equal(
        restricted,
        9 - allowedCounts[slug] + 6 * (1 - pages),
      );

      assert.equal(
        await page.getByText("Activity feed unavailable").count(),
        Number(expected.includes("audit.read")),
      );

      if (slug === "super-admin") {
        await dashboardImages(page);
      }

      if (slug === "support-agent") {
        await page.screenshot({
          caret: "initial",
          path: review + "filtered.png",
        });
      }

      process.send(
        "verified " +
          slug +
          " visible " +
          items.length +
          " denied metrics " +
          restricted,
      );
    } finally {
      await context.close();
    }
  }
}
