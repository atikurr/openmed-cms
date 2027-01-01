import assert from "node:assert/strict";
import test from "node:test";

import {
  activeModule,
  breadcrumbs,
  navigation,
  previewPath,
  workspaceNavigation,
} from "../src/components/admin/navigation.ts";

/* =========================================================
   NAVIGATION INVENTORY
========================================================= */

const modules = navigation.flatMap((group) => group.items);

/* =========================================================
   NAVIGATION STRUCTURE
========================================================= */

test("six groups have unique labels across all 27 modules", () => {
  assert.equal(navigation.length, 6);

  assert.equal(modules.length, 27);

  assert.equal(new Set(modules.map((item) => item.label)).size, modules.length);
});

/* =========================================================
   DESIGN PREVIEW ISOLATION
========================================================= */

test("only the dashboard preview can be opened", () => {
  assert.deepEqual(
    modules.filter((item) => item.href),
    [
      {
        label: "Dashboard",
        href: previewPath,
      },
    ],
  );
});

/* =========================================================
   ACTIVE ROUTE BOUNDARIES
========================================================= */

test("matching respects path segment boundaries", () => {
  assert.equal(activeModule(previewPath + "/draft")?.label, "Dashboard");

  assert.equal(activeModule(previewPath + "-other"), undefined);

  assert.equal(activeModule("/admin/dashboard"), undefined);
});

/* =========================================================
   SAFE BREADCRUMB LABELS
========================================================= */

test("breadcrumbs use approved display labels and never disclose path IDs", () => {
  assert.deepEqual(breadcrumbs(previewPath + "/123456", ["Details"]), [
    "Workspace",
    "Dashboard",
    "Details",
  ]);

  assert.deepEqual(breadcrumbs("/private-id"), ["Workspace"]);
});

/* =========================================================
   SELF-SERVICE NAVIGATION
========================================================= */

test("self-service remains available without business grants", () => {
  const groups = workspaceNavigation([]);

  assert.deepEqual(
    groups.flatMap((group) => group.items.map((item) => item.href)),
    ["/admin/dashboard", "/admin/security"],
  );

  assert(groups.every((group) => group.items.length > 0));
});

/* =========================================================
   SUPPORT ROLE ISOLATION
========================================================= */

test("support sees only assigned lead navigation and self-service", () => {
  const items = workspaceNavigation(["leads.read", "notes.manage"]).flatMap(
    (group) => group.items,
  );

  assert.deepEqual(
    items.map((item) => item.label),
    ["Dashboard", "Leads and CRM", "Security"],
  );

  assert(!items[1].href);
});

/* =========================================================
   CONTENT AND CATALOG ACCESS
========================================================= */

test("catalog access requires read and packages stay under Market Access", () => {
  const groups = workspaceNavigation(["pages.read"]);

  assert.deepEqual(
    groups.flatMap((group) =>
      group.items.flatMap((item) => (item.href ? [item.href] : [])),
    ),
    [
      "/admin/dashboard",
      "/admin/pages",
      "/admin/services",
      "/admin/technologies",
      "/admin/market-access",
      "/admin/blog",
      "/admin/news",
      "/admin/case-studies",
      "/admin/academy",
      "/admin/security",
    ],
  );

  assert.equal(
    activeModule("/admin/market-access/packages", groups)?.label,
    "Market Access",
  );

  assert.equal(
    activeModule("/admin/services", workspaceNavigation(["pages.edit"])),
    undefined,
  );
});

/* =========================================================
   CONTENT ROUTE RESOLUTION
========================================================= */

test("new content modules resolve their nested routes", () => {
  const groups = workspaceNavigation(["pages.read"]);

  for (const [path, label] of [
    ["/admin/blog", "Blog"],
    ["/admin/news", "News"],
    ["/admin/case-studies", "Case Studies"],
    ["/admin/academy", "Academy"],
  ]) {
    assert.equal(activeModule(path, groups)?.label, label);

    assert.equal(activeModule(path + "/new", groups)?.label, label);

    assert.equal(activeModule(path + "-other", groups), undefined);
  }
});

/* =========================================================
   CONTENT PERMISSION ISOLATION
========================================================= */

test("new content modules remain hidden without read permission", () => {
  for (const grants of [
    [],
    ["pages.edit"],
    ["pages.publish"],
    ["news.publish"],
  ]) {
    const groups = workspaceNavigation(grants);

    for (const path of [
      "/admin/blog",
      "/admin/news",
      "/admin/case-studies",
      "/admin/academy",
    ]) {
      assert.equal(activeModule(path, groups), undefined);
    }
  }
});

/* =========================================================
   NEWS AND MEDIA PERMISSION REGRESSION
========================================================= */

test("news and media navigation require their respective grants", () => {
  const paths = (grants) =>
    workspaceNavigation(grants)
      .flatMap((group) => group.items)
      .map((item) => item.href);

  // News follows the backend read-permission contract.

  assert.ok(paths(["pages.read"]).includes("/admin/news"));

  assert.ok(!paths(["news.publish"]).includes("/admin/news"));

  assert.ok(!paths([]).includes("/admin/news"));

  // Media Library requires its explicit media grant.

  assert.ok(paths(["media.manage"]).includes("/admin/media"));

  assert.ok(!paths(["pages.read"]).includes("/admin/media"));

  assert.ok(!paths([]).includes("/admin/media"));

  // Both routes are available when both grants are present.

  const combined = workspaceNavigation(["pages.read", "media.manage"]);

  assert.equal(activeModule("/admin/news", combined)?.label, "News");

  assert.equal(activeModule("/admin/media", combined)?.label, "Media Library");

  assert.equal(activeModule("/admin/news-other", combined), undefined);

  assert.equal(activeModule("/admin/media-other", combined), undefined);
});
