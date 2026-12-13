import { randomBytes, randomUUID } from "node:crypto";

import { TOTP } from "otpauth";
import { describe, expect, it } from "vitest";

import { permissions } from "../../src/database/seeds.js";
import { systemRoles } from "../../src/modules/auth/auth.validation.js";
import {
  mfaVault,
  recoverySet,
  useRecovery,
} from "../../src/modules/auth/mfa.crypto.js";
import { grantPlan } from "../../src/modules/auth/operator.js";
import {
  allowed,
  matrix,
  roleAllows,
} from "../../src/modules/auth/permissions.js";

import type { Principal } from "../../src/modules/auth/permissions.js";

function actor(role: keyof typeof matrix): Principal {
  return {
    id: randomUUID(),
    roles: [role],
    permissions: [...matrix[role]],
    recent: true,
  };
}

describe("Approved V2 grants and object scope", () => {
  it("matches the system catalog without implicit or wildcard grants", () => {
    const roles = grantPlan();
    expect(roles.map((role) => role.slug)).toEqual(Object.keys(systemRoles));
    expect(roles.map((role) => role.keys.length)).toEqual([22, 12, 3, 2, 4, 2]);
    expect(matrix["super-admin"]).toEqual(permissions);
    for (const role of roles) {
      expect(new Set(role.keys).size).toBe(role.keys.length);
      for (const key of role.keys) expect(permissions).toContain(key);
    }
  });
  it.each(["leads.export", "knowledge.approve", "chatbot.manage"] as const)(
    "requires a recent explicit Super Admin grant for %s",
    (key) => {
      const scope = {
        resource: key.split(".")[0] ?? "",
        inScope: true,
        approved: true,
      };
      const root = actor("super-admin");
      expect(allowed(root, key, scope)).toBe(true);
      expect(allowed({ ...root, recent: false }, key, scope)).toBe(false);
      expect(allowed({ ...root, permissions: [] }, key, scope)).toBe(false);
      for (const role of Object.keys(matrix).filter(
        (slug) => slug !== "super-admin",
      ))
        expect(roleAllows(role, true, key)).toBe(false);
      expect(roleAllows("custom", false, key)).toBe(false);
    },
  );
  it("prevents self-elevation, protected edits and unknown grants", () => {
    const root = actor("super-admin");
    const target = {
      resource: "users",
      inScope: true,
      target: root.id,
      protectedAccount: true,
    };
    expect(allowed(root, "users.manage", target)).toBe(false);
    expect(allowed(actor("administrator"), "users.manage", target)).toBe(false);
    expect(allowed(root, "users.delete", target)).toBe(false);
    expect(
      allowed(root, "roles.manage", {
        ...target,
        resource: "roles",
        target: "other",
      }),
    ).toBe(false);
    expect(roleAllows("super-admin", false, "pages.read")).toBe(false);
    expect(roleAllows("custom", false, "users.manage")).toBe(false);
    expect(roleAllows("custom", false, "pages.edit")).toBe(true);
  });
  it("limits support access to assigned leads and owned notes", () => {
    const support = actor("support-agent");
    const scope = {
      resource: "notes",
      inScope: true,
      assignedTo: support.id,
      author: support.id,
    };
    expect(allowed(support, "notes.manage", scope)).toBe(true);
    expect(
      allowed(support, "notes.manage", { ...scope, assignedTo: "other" }),
    ).toBe(false);
    expect(
      allowed(support, "notes.manage", { ...scope, author: "other" }),
    ).toBe(false);
    expect(
      allowed(actor("sales-manager"), "leads.assign", {
        resource: "leads",
        inScope: true,
        approved: true,
        assignedTo: support.id,
      }),
    ).toBe(true);
  });
  it.each([
    "pages.edit",
    "pages.publish",
    "media.manage",
    "themes.manage",
    "menus.manage",
    "seo.manage",
  ])("requires explicit resource scope for %s", (key) => {
    const admin = actor("administrator");
    const scope = {
      resource: key.split(".")[0] ?? "",
      inScope: true,
      approved: true,
    };
    expect(allowed(admin, key, scope)).toBe(true);
    expect(allowed(admin, key, { ...scope, inScope: false })).toBe(false);
    expect(allowed(admin, key, { ...scope, resource: "settings" })).toBe(false);
  });
  it("restricts generic settings to public fields", () => {
    const admin = actor("administrator");
    const scope = { resource: "settings", inScope: true };
    expect(allowed(admin, "settings.manage", scope)).toBe(false);
    expect(
      allowed(admin, "settings.manage", { ...scope, publicSetting: true }),
    ).toBe(true);
  });
});

describe("Encrypted TOTP and recovery material", () => {
  it("authenticates the account, ciphertext and key version", () => {
    const key = randomBytes(32);
    const vault = mfaVault(key, 1);
    const { secret, encrypted } = vault.enroll("first");
    const now = Date.now();
    const totp = new TOTP({ secret });
    const code = totp.generate({ timestamp: now });
    expect(JSON.stringify(encrypted)).not.toContain(secret);
    expect(vault.check("first", encrypted, code, now)).toBe(
      Math.floor(now / 30000),
    );
    expect(vault.check("second", encrypted, code, now)).toBeNull();
    expect(vault.check("first", encrypted, code, now + 90000)).toBeNull();
    expect(vault.check("first", encrypted, "bad", now)).toBeNull();
    expect(
      vault.check(
        "first",
        { ...encrypted, tag: randomBytes(16).toString("base64url") },
        code,
        now,
      ),
    ).toBeNull();
    expect(mfaVault(key, 2).check("first", encrypted, code, now)).toBeNull();
    expect(
      mfaVault(randomBytes(32), 1).check("first", encrypted, code, now),
    ).toBeNull();
  });
  it("rejects invalid encryption material before enrollment", () => {
    expect(() => mfaVault(randomBytes(31), 1)).toThrow(/Invalid/);
    expect(() => mfaVault(randomBytes(32), 0)).toThrow(/Invalid/);
  });
  it("displays six codes once, rejects malformed and superseded codes", async () => {
    const first = await recoverySet();
    const next = await recoverySet();
    const code = first.codes[0] ?? "";
    expect(first.records).toHaveLength(6);
    expect(JSON.stringify(first.records)).not.toContain(code);
    expect(await useRecovery(first.records, "bad")).toBe(false);
    expect(await useRecovery(first.records, code)).toBe(true);
    expect(await useRecovery(first.records, code)).toBe(false);
    expect(await useRecovery(next.records, code)).toBe(false);
  });
});
