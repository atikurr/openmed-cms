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
