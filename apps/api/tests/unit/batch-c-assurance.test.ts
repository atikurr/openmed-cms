import { randomBytes, randomUUID } from "node:crypto";

import mongoose, { Types } from "mongoose";
import { TOTP } from "otpauth";
import { describe, expect, it, vi } from "vitest";

import { randomToken } from "../../src/modules/auth/auth.tokens.js";
import {
  accountChanges,
  principal,
  resolveRoles,
} from "../../src/modules/auth/authorization.js";
import {
  MfaCredential,
  Session,
} from "../../src/modules/auth/credential.model.js";
import { AuditLog } from "../../src/modules/auth/history.model.js";
import {
  Permission,
  Role,
  User,
} from "../../src/modules/auth/identity.model.js";
import { mfaVault } from "../../src/modules/auth/mfa.crypto.js";
import { disposableMfa } from "../../src/modules/auth/mfa.service.js";
import {
  applyFixturePlan,
  grantPlan,
  provisionFixture,
} from "../../src/modules/auth/operator.js";
import { hashPassword } from "../../src/modules/auth/password.js";
import { matrix } from "../../src/modules/auth/permissions.js";
import { reads, transaction } from "../fixtures/auth-store.js";

vi.mock("../../src/modules/auth/disposable.js", () => ({
  disposableGuard: () => vi.fn(),
}));

const id = new Types.ObjectId();
const grants = matrix["super-admin"].map(
  (key) => new Permission({ key, isSystem: true }),
);
const root = new Role({
  name: "Super Admin",
  slug: "super-admin",
  isSystem: true,
  permissionIds: grants.map((grant) => grant._id),
});
const email = "synthetic@example.test";
const requestId = randomUUID();
const browser = randomToken();
const mfa = disposableMfa("offline", vi.fn(), mfaVault(randomBytes(32), 1));
const change = accountChanges("offline", vi.fn());
const operator = {
  email,
  displayName: "Synthetic",
  authorization: "disposable-only",
  activate: true,
  requestId,
};
const prepare = () =>
  provisionFixture("offline", vi.fn(), operator, async () => randomUUID());

function active() {
  return new User({
    _id: id,
    email,
    roleIds: [root._id],
    status: "active",
    emailVerifiedAt: new Date(),
    passwordChangedAt: new Date(),
  });
}

function actorReads() {
  const session = new Session({
    userId: id,
    createdAt: new Date(),
    credentialVersion: 1,
    assurance: "totp",
  });
  return [session, { _id: id }, { _id: id }, active(), [root], grants];
}

describe("Trusted authorization reads", () => {
  it("requires every assigned role to exist and be enabled", async () => {
    const query = reads([]);
    expect(await resolveRoles([root._id], transaction)).toBeNull();
    const executed = query.mock.contexts[0];
    if (!(executed instanceof mongoose.Query))
      throw new Error("Missing role query");
    expect(executed.getFilter()).toMatchObject({
      disabledAt: null,
      deletedAt: null,
    });
  });
  it("denies partial and unknown system grants", async () => {
    reads(
      [root],
      grants.slice(1),
      [root],
      [...grants.slice(1), new Permission({ key: "other.unknown" })],
    );
    expect(await resolveRoles([root._id], transaction)).toBeNull();
    expect(await resolveRoles([root._id], transaction)).toBeNull();
  });
  it("allows custom editorial scopes but refuses protected slugs", async () => {
    const grant = new Permission({ key: "pages.read" });
    const role = new Role({ slug: "proofreader", permissionIds: [grant._id] });
    reads([role], [grant]);
    expect(await resolveRoles([role._id], transaction)).toEqual({
      roles: ["proofreader"],
      permissions: ["pages.read"],
    });
    const forged = new Role({
      slug: "super-admin",
      permissionIds: [grant._id],
    });
    vi.mocked(mongoose.Query.prototype.exec)
      .mockResolvedValueOnce([forged])
      .mockResolvedValueOnce([grant]);
    expect(await resolveRoles([forged._id], transaction)).toBeNull();
  });
  it("does not turn a simulation marker into an administrator", async () => {
    reads(
      new Session({
        userId: id,
        credentialVersion: 1,
        assurance: "synthetic-mfa",
      }),
      active(),
    );
    expect(await principal(browser, transaction)).toBeNull();
  });
  it("blocks self-assignment and records the denial", async () => {
    reads(root, ...actorReads(), active());
    expect(await change(browser, id, [root._id], requestId)).toBe(false);
    expect(
      vi.mocked(mongoose.Model.prototype.save).mock.contexts[0],
    ).toMatchObject({ outcome: "denied", requestId });
  });
  it("refuses disabling the last eligible Super Admin", async () => {
    const target = new User({ status: "active", roleIds: [root._id] });
    reads(root, ...actorReads(), target, null);
    expect(await change(browser, target._id, "disable", requestId)).toBe(false);
    expect(target.status).toBe("active");
    expect(Session.collection.updateMany).not.toHaveBeenCalled();
  });
  it("revokes sessions and increments the version on assignment", async () => {
    const target = new User({ status: "active", credentialVersion: 2 });
    reads(root, ...actorReads(), target, [root], grants);
    expect(await change(browser, target._id, [root._id], requestId)).toBe(true);
    expect(target.credentialVersion).toBe(3);
    expect(Session.collection.updateMany).toHaveBeenCalledOnce();
  });
});

describe("Operator provisioning prerequisites", () => {
  it("rejects incomplete permission catalogs", async () => {
    reads(root, [root], []);
    await expect(prepare()).rejects.toThrow(/unavailable/);
    expect(mongoose.Model.prototype.save).not.toHaveBeenCalled();
  });
  it("validates the operator approval before reading any password", async () => {
    const prompt = vi.fn();
    await expect(
      provisionFixture(
        "offline",
        vi.fn(),
        { ...operator, activate: false },
        prompt,
      ),
    ).rejects.toThrow(/approval/);
    expect(prompt).not.toHaveBeenCalled();
  });
  it("preserves existing users and audits new accounts", async () => {
    reads(root, [root], grants, active(), root, [root], grants, null);
    expect(await prepare()).toBe("existing");
    expect(mongoose.Model.prototype.save).not.toHaveBeenCalled();
    expect(await prepare()).toBe("created");
    expect(
      vi.mocked(mongoose.Model.prototype.save).mock.contexts[1],
    ).toMatchObject({ action: "users.provision" });
  });
  it("refuses to overwrite conflicting existing role grants", async () => {
    reads(root, [root], grants.slice(1));
    await expect(applyFixturePlan("offline", vi.fn())).rejects.toThrow(
      /unavailable/,
    );
    expect(mongoose.Model.prototype.save).not.toHaveBeenCalled();
  });

  it("audits each seed plan role and refuses missing grants", async () => {
    const assignments = grantPlan().flatMap(({ keys }) => [
      new Role(),
      keys.map((key) => new Permission({ key })),
    ]);
    reads(...assignments, new Role(), []);
    await applyFixturePlan("offline", vi.fn());
    const events = vi
      .mocked(mongoose.Model.prototype.save)
      .mock.contexts.filter((record: unknown) => record instanceof AuditLog);
    expect(events).toHaveLength(6);
    await expect(applyFixturePlan("offline", vi.fn())).rejects.toThrow(
      /unavailable/,
    );
  });
});

async function enroll() {
  const user = active();
  const password = randomUUID();
  user.passwordHash = await hashPassword(password);
  reads(user, user, [root], grants, null);
  const challenge = await mfa.begin({ email, password }, browser, requestId);
  const factor = vi.mocked(mongoose.Model.prototype.save).mock.contexts[0];
  if (!challenge?.secret || !(factor instanceof MfaCredential))
    throw new Error("Enrollment missing");
  const code = new TOTP({ secret: challenge.secret }).generate();
  const payload = { id: challenge.id, proof: challenge.proof, code };
  const query = vi.mocked(mongoose.Query.prototype.exec);
  function queue(...items: unknown[]) {
    for (const item of items) query.mockResolvedValueOnce(item);
  }
  return { factor, user, payload, queue, secret: challenge.secret, password };
}

describe("Challenge state machine", () => {
  it("denies a missing account without creating any authenticator", async () => {
    reads(null);
    expect(
      await mfa.begin({ email, password: randomUUID() }, browser, requestId),
    ).toBeNull();
    expect(
      vi.mocked(mongoose.Model.prototype.save).mock.contexts[0],
    ).toMatchObject({ outcome: "failure" });
  });
  it("requires the same browser and current credential version", async () => {
    const { factor, user, payload, queue } = await enroll();
    queue(factor, user);
    expect(
      await mfa.finish(payload, randomToken(), "enroll", requestId),
    ).toBeNull();
    user.credentialVersion++;
    queue(factor, user);
    expect(await mfa.finish(payload, browser, "enroll", requestId)).toBeNull();
    expect(factor.state).toBe("pending");
  });
  it("charges an invalid code to the challenge without granting a session", async () => {
    const { factor, user, payload, queue } = await enroll();
    queue(factor, user, [root], grants);
    expect(
      await mfa.finish(
        { ...payload, code: "bad" },
        browser,
        "enroll",
        requestId,
      ),
    ).toBeNull();
    expect(factor.attempts).toBe(1);
    expect(factor.state).toBe("pending");
  });
  it("aborts enrollment at the active session limit", async () => {
    const { factor, user, payload, queue } = await enroll();
    queue(factor, user, [root], grants, 5);
    await expect(
      mfa.finish(payload, browser, "enroll", requestId),
    ).rejects.toThrow(/unavailable/);
  });

  it("activates only after confirmation and consumes challenge state", async () => {
    const { factor, user, payload, queue } = await enroll();
    queue(factor, user, [root], grants, 0);
    const result = await mfa.finish(payload, browser, "enroll", requestId);
    expect(result?.codes).toHaveLength(6);
    expect(factor.state).toBe("verified");
    expect(factor.challengeHash).toBeUndefined();
    expect(JSON.stringify(factor)).not.toContain("recoveryCodes");
    expect(JSON.stringify(factor)).not.toContain("encryptedTotp");
    queue(null);
    expect(await mfa.finish(payload, browser, "enroll", requestId)).toBeNull();
  });
  it("fails closed for expired and exhausted challenges", async () => {
    const { factor, payload, queue } = await enroll();
    factor.challengeExpiresAt = new Date(0);
    queue(factor);
    expect(await mfa.finish(payload, browser, "enroll", requestId)).toBeNull();
    factor.challengeExpiresAt = new Date(Date.now() + 30000);
    factor.attempts = 5;
    queue(factor);
    expect(await mfa.finish(payload, browser, "enroll", requestId)).toBeNull();
  });

  it("revokes existing sessions after a fresh recovery code batch", async () => {
    const { factor, queue, secret } = await enroll();
    factor.state = "verified";
    factor.verifiedAt = new Date();
    queue(...actorReads(), factor);
    const code = new TOTP({ secret }).generate();
    const codes = await mfa.regenerate(browser, code, requestId);
    expect(codes).toHaveLength(6);
    expect(Session.collection.updateMany).toHaveBeenCalledOnce();
    queue(...actorReads(), factor);
    expect(await mfa.regenerate(browser, code, requestId)).toBeNull();
  });

  it("never redisplays the enrollment secret or consumed recovery material", async () => {
    const { factor, user, payload, queue, password } = await enroll();
    queue(factor, user, [root], grants, 0);
    const first = await mfa.finish(payload, browser, "enroll", requestId);
    queue(user, user, [root], grants, factor);
    const pending = await mfa.begin({ email, password }, browser, requestId);
    expect(pending?.secret).toBeUndefined();
    queue(factor, user, [root], grants, 0);
    const result = await mfa.finish(
      { id: pending?.id, proof: pending?.proof, code: first?.codes?.[0] },
      browser,
      "recovery",
      requestId,
    );
    expect(result?.issued.token).toBeDefined();
    expect(result?.codes).toBeUndefined();
    expect(factor.recoveryCodes?.[0]?.consumedAt).toBeInstanceOf(Date);
    expect(Session.collection.updateMany).toHaveBeenCalledOnce();
  });

  it("aborts rather than returning credentials on audit failure", async () => {
    const { factor, user, payload, queue } = await enroll();
    queue(factor, user, [root], grants);
    vi.spyOn(AuditLog.prototype, "save").mockRejectedValueOnce(
      new Error("Unavailable"),
    );
    await expect(
      mfa.finish(payload, browser, "enroll", requestId),
    ).rejects.toThrow(/operation unavailable/);
  });
});
