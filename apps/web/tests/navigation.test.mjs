import assert from "node:assert/strict";
import test from "node:test";

import {
  activeModule,
  breadcrumbs,
  navigation,
  previewPath,
  workspaceNavigation,
} from "../src/components/admin/navigation.ts";

const modules = navigation.flatMap((group) => group.items);

test("six groups have unique labels across all 27 modules", () => {
  assert.equal(navigation.length, 6);
  assert.equal(modules.length, 27);

  assert.equal(new Set(modules.map((item) => item.label)).size, modules.length);
});

test("only the dashboard preview can be opened", () => {
  assert.deepEqual(
    modules.filter((item) => item.href),
    [{ label: "Dashboard", href: previewPath }],
  );
});

test("matching respects path segment boundaries", () => {
  assert.equal(activeModule(previewPath + "/draft")?.label, "Dashboard");

  assert.equal(activeModule(previewPath + "-other"), undefined);

  assert.equal(activeModule("/admin/dashboard"), undefined);
});

test("breadcrumbs use approved display labels and never disclose path IDs", () => {
  assert.deepEqual(breadcrumbs(previewPath + "/123456", ["Details"]), [
    "Workspace",
    "Dashboard",
    "Details",
  ]);

  assert.deepEqual(breadcrumbs("/private-id"), ["Workspace"]);
});

test("self-service remains available without business grants", () => {
  const groups = workspaceNavigation([]);

  assert.deepEqual(
    groups.flatMap((group) => group.items.map((item) => item.href)),
    ["/admin/dashboard", "/admin/security"],
  );

  assert(groups.every((group) => group.items.length > 0));
});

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

test("new content modules resolve their nested routes", () => {
  const groups = workspaceNavigation(["pages.read"]);

  for (const [path, label] of [
    ["/admin/blog", "Blog"],
    ["/admin/case-studies", "Case Studies"],
    ["/admin/academy", "Academy"],
  ]) {
    assert.equal(activeModule(path, groups)?.label, label);

    assert.equal(activeModule(path + "/new", groups)?.label, label);

    assert.equal(activeModule(path + "-other", groups), undefined);
  }
});

test("new content modules remain hidden without read permission", () => {
  for (const grants of [[], ["pages.edit"], ["pages.publish"]]) {
    const groups = workspaceNavigation(grants);

    for (const path of [
      "/admin/blog",
      "/admin/case-studies",
      "/admin/academy",
    ]) {
      assert.equal(activeModule(path, groups), undefined);
    }
  }
});
