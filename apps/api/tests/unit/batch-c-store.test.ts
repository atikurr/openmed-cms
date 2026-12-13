import { randomUUID } from "node:crypto";

import mongoose, { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";

import { recordAttempt } from "../../src/modules/auth/auth.audit.js";
import { digest, randomToken } from "../../src/modules/auth/auth.tokens.js";
import {
  PasswordReset,
  Session,
} from "../../src/modules/auth/credential.model.js";
import {
  AuditLog,
  LoginHistory,
} from "../../src/modules/auth/history.model.js";
import { Role, User } from "../../src/modules/auth/identity.model.js";
import { prepareAdministrator } from "../../src/modules/auth/provisioning.js";
import { disposableResets } from "../../src/modules/auth/reset.service.js";
import {
  atomic,
  lockAccount,
} from "../../src/modules/auth/session.repository.js";
import { disposableSessions } from "../../src/modules/auth/session.service.js";

import { reads, transaction } from "../fixtures/auth-store.js";

vi.mock("../../src/modules/auth/disposable.js", () => ({
  disposableGuard: () => vi.fn(),
}));

const userId = new Types.ObjectId();
const requestId = randomUUID();
const token = randomToken();
const account = new User({
  _id: userId,
  email: "example@example.test",
  displayName: "Fixture",
  credentialVersion: 1,
});
const services = disposableSessions("offline", vi.fn());
const delivery = { send: vi.fn(async () => {}) };
const resets = disposableResets(
  "offline",
  vi.fn(),
  delivery,
  "https://example.test",
);

function record() {
  return new Session({
    userId,
    credentialVersion: 1,
    tokenHash: digest(token),
    createdAt: new Date(Date.now() - 200000),
    lastActivityAt: new Date(Date.now() - 100000),
    idleExpiresAt: new Date(Date.now() + 10000),
    absoluteExpiresAt: new Date(Date.now() + 120000),
    assurance: "synthetic-mfa",
  });
}

describe("Session transaction decisions", () => {
  it("rejects failed transactions without leaking driver details", async () => {
    await expect(
      atomic(async () => {
        throw new Error(token);
      }),
    ).rejects.toThrow(/^Authentication operation unavailable$/);
  });
  it("denies missing accounts at the serialization point", async () => {
    vi.mocked(User.collection.updateOne).mockResolvedValueOnce({
      acknowledged: true,
      matchedCount: 0,
      modifiedCount: 0,
      upsertedCount: 0,
      upsertedId: null,
    });
    await expect(lockAccount(userId, transaction)).rejects.toThrow(
      "Account unavailable",
    );
  });
  it("issues only for eligible accounts below capacity", async () => {
    reads(account, 4);
    const result = await services.issue(userId, requestId, "synthetic-mfa");
    expect(
      result.session.idleExpiresAt.getTime() -
        result.session.createdAt.getTime(),
    ).toBe(1800000);
    expect(JSON.stringify(result.session)).not.toContain(result.token);
  });
  it("rejects a full account without inserting", async () => {
    reads(account, 5);
    await expect(
      services.issue(userId, requestId, "synthetic-mfa"),
    ).rejects.toThrow(/unavailable/);
    expect(mongoose.Model.prototype.save).not.toHaveBeenCalled();
  });
  it("rejects an absent account or stale credential", async () => {
    reads(null, record(), null);
    await expect(
      services.issue(userId, requestId, "synthetic-mfa"),
    ).rejects.toThrow(/unavailable/);
    expect(await services.validate(token)).toBeNull();
  });
  it("does not query malformed tokens", async () => {
    expect(await services.validate("bad")).toBeNull();
    expect(mongoose.connection.transaction).not.toHaveBeenCalled();
  });
  it("rejects expired deadlines before extending activity", async () => {
    const expired = record();
    expired.idleExpiresAt = new Date(0);
    reads(expired, account);
    expect(await services.validate(token)).toBeNull();
    expect(mongoose.Model.prototype.save).not.toHaveBeenCalled();
  });
  it("refreshes activity within the absolute cap and exposes safe views", async () => {
    const session = record();
    reads(session, account, session, account, [session]);
    const current = await services.validate(token);
    expect(current?.idleExpiresAt).toEqual(session.absoluteExpiresAt);
    expect(await services.list(token)).toEqual([current]);
    expect(current).not.toHaveProperty("tokenHash");
  });
  it("replaces the digest and records rotation", async () => {
    const session = record();
    reads(session, account);
    const rotated = await services.rotate(token, requestId);
    expect(rotated?.token).not.toEqual(token);
    expect(session.tokenHash).toBe(digest(rotated?.token ?? ""));
    expect(mongoose.Model.prototype.save).toHaveBeenCalledTimes(2);
  });
  it.each(["current", "all", "others"] as const)(
    "restricts %s revocation to the owner",
    async (scope) => {
      reads(record(), account);
      expect(await services.revoke(token, scope, requestId)).toBe(1);
      expect(Session.collection.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ userId, revokedAt: null }),
        expect.anything(),
        { session: transaction },
      );
    },
  );
  it("rejects unsafe owned session identifiers", async () => {
    reads(record(), account);
    await expect(
      services.revoke(token, { ownedId: "bad" }, requestId),
    ).rejects.toThrow(/unavailable/);
    expect(Session.collection.updateMany).not.toHaveBeenCalled();
  });
  it("invalidates compromised credentials and audits", async () => {
    expect(await services.invalidate(userId, "compromise", requestId)).toBe(1);
    expect(mongoose.Model.prototype.save).toHaveBeenCalledOnce();
  });
});

describe("Reset delivery and consumption", () => {
  const email = account.email;
  const input = { token, password: randomUUID() };
  it("suppresses malformed, unknown and ineligible recipients", async () => {
    reads(null);
    for (const recipient of ["bad", "outside@example.org", email]) {
      expect(await resets.request({ email: recipient }, requestId)).toEqual({
        accepted: true,
      });
    }
    expect(delivery.send).not.toHaveBeenCalled();
  });
  it("supersedes prior tokens without putting the new secret in the receipt", async () => {
    const old = new PasswordReset({ userId });
    reads(account, [old]);
    const receipt = await resets.request({ email }, requestId);
    expect(old.consumedAt).toBeInstanceOf(Date);
    expect(receipt).toEqual({ accepted: true });
    expect(delivery.send).toHaveBeenCalledWith(email, expect.any(URL));
  });
  it("invalidates the failed delivery", async () => {
    const pending = new PasswordReset({ userId });
    reads(account, [], pending);
    delivery.send.mockRejectedValueOnce(new Error("Transport unavailable"));
    expect(await resets.request({ email }, requestId)).toEqual({
      accepted: true,
    });
    expect(pending.consumedAt).toBeInstanceOf(Date);
  });
  it("rejects invalid inputs before hashing and rechecks for concurrent consumption", async () => {
    const pending = new PasswordReset({ userId });
    reads(null, pending, account, null);
    expect(await resets.consume({}, requestId)).toBe(false);
    expect(await resets.consume(input, requestId)).toBe(false);
    expect(await resets.consume(input, requestId)).toBe(false);
    expect(Session.collection.updateMany).not.toHaveBeenCalled();
  });
  it("updates a valid account and revokes sessions", async () => {
    const user = new User({ credentialVersion: 3 });
    const pending = new PasswordReset({ userId: user._id });
    reads(pending, user, pending, [pending]);
    expect(await resets.consume(input, requestId)).toBe(true);
    expect(user.credentialVersion).toBe(4);
    expect(user.passwordHash).toMatch(/^\$argon2id/);
    expect(pending.consumedAt).toBeInstanceOf(Date);
    expect(Session.collection.updateMany).toHaveBeenCalledOnce();
  });
});

describe("Audit and operator failures", () => {
  const input = {
    email: account.email,
    displayName: "Fixture",
    password: randomUUID(),
    requestId,
    role: "super-admin",
    activate: false,
    authorization: "disposable-only",
  };
  const prepare = () => prepareAdministrator(input, "offline", vi.fn());
  it("keeps password verification separate from successful login", async () => {
    await recordAttempt(requestId, userId, true);
    const events = vi.mocked(mongoose.Model.prototype.save).mock.contexts;
    expect(events[0]).toBeInstanceOf(LoginHistory);
    expect(events[0]).toMatchObject({ outcome: "failure", requestId });
    expect(events[1]).toBeInstanceOf(AuditLog);
    expect(events[1]).toMatchObject({ outcome: "success", requestId });
  });
  it("propagates failed audit saves to the transaction", async () => {
    vi.spyOn(AuditLog.prototype, "save").mockRejectedValueOnce(
      new Error("Audit failure"),
    );
    await expect(recordAttempt(requestId, undefined, false)).rejects.toThrow(
      "Audit failure",
    );
  });
  it("prepares disabled users only with an inert system role", async () => {
    reads(new Role(), null);
    expect(await prepare()).toBe("prepared");
    expect(
      vi.mocked(mongoose.Model.prototype.save).mock.contexts[0],
    ).toMatchObject({ status: "disabled" });
  });
  it("preserves existing users", async () => {
    reads(new Role(), account);
    expect(await prepare()).toBe("existing");
    expect(mongoose.Model.prototype.save).not.toHaveBeenCalled();
  });
  it("refuses unexpected grants and sanitizes errors", async () => {
    reads(new Role({ permissionIds: [userId] }));
    await expect(prepare()).rejects.toThrow(
      /^Administrator preparation failed$/,
    );
  });
});
