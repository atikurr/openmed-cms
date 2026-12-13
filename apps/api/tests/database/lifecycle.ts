import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mock } from "node:test";

import {
  digest,
  limits,
  randomToken,
} from "../../src/modules/auth/auth.tokens.js";
import {
  PasswordReset,
  Session,
} from "../../src/modules/auth/credential.model.js";
import { AuditLog } from "../../src/modules/auth/history.model.js";
import { User } from "../../src/modules/auth/identity.model.js";
import {
  hashPassword,
  verifyPassword,
} from "../../src/modules/auth/password.js";
import { disposableResets } from "../../src/modules/auth/reset.service.js";
import { disposableSessions } from "../../src/modules/auth/session.service.js";

import type { SessionService } from "../../src/modules/auth/session.service.js";
import type { Types } from "mongoose";

async function fixture() {
  return new User({
    displayName: "Synthetic user",
    email: randomUUID() + "@example.test",
    passwordHash: await hashPassword(randomUUID()),
    passwordChangedAt: new Date(),
    emailVerifiedAt: new Date(),
    status: "active",
  }).save();
}

async function verifyRotation(service: SessionService, userId: Types.ObjectId) {
  const issue = () => service.issue(userId, randomUUID(), "synthetic-mfa");
  const original = await issue();
  const stored = await Session.collection.findOne({ userId });
  assert(stored && stored.tokenHash === digest(original.token));
  assert(!JSON.stringify(stored).includes(original.token));
  const safe = await service.validate(original.token);
  assert(safe && !JSON.stringify(safe).includes(stored.tokenHash));
  assert(!Object.hasOwn(safe, "credentialVersion"));
  assert.equal(safe.lastActivityAt.getTime(), stored.lastActivityAt.getTime());

  const rotations = await Promise.all([
    service.rotate(original.token, randomUUID()),
    service.rotate(original.token, randomUUID()),
  ]);
  assert.equal(rotations.filter(Boolean).length, 1);
  const winner = rotations.find(Boolean);
  assert(winner && (await service.validate(winner.token)));
  assert.equal(await service.validate(original.token), null);

  const others = await Promise.all([issue(), issue(), issue()]);
  const overflow = await Promise.allSettled([issue(), issue()]);
  assert.equal(
    overflow.filter((result) => result.status === "fulfilled").length,
    1,
  );
  assert.equal((await service.list(winner.token))?.length, 5);

  const outsider = await fixture();
  const separate = await service.issue(
    outsider._id,
    randomUUID(),
    "synthetic-mfa",
  );
  assert.equal(
    await service.revoke(
      winner.token,
      { ownedId: separate.session.id },
      randomUUID(),
    ),
    0,
  );
  assert(await service.validate(separate.token));
  const target = others[0];
  assert(target);
  assert.equal(
    await service.revoke(
      winner.token,
      { ownedId: target.session.id },
      randomUUID(),
    ),
    1,
  );
  assert.equal(await service.rotate(target.token, randomUUID()), null);
  assert.equal(await service.revoke(winner.token, "others", randomUUID()), 3);
  assert.equal(await service.revoke(winner.token, "current", randomUUID()), 1);
  assert.equal(
    await service.revoke(winner.token, "current", randomUUID()),
    null,
  );
  assert.equal(await service.validate(winner.token), null);
  const current = await issue();
  const sibling = await issue();
  const requestId = randomUUID();
  assert.equal(await service.revoke(current.token, "all", requestId), 2);
  assert.equal(await service.validate(sibling.token), null);
  assert(await AuditLog.exists({ requestId, action: "users.logout_all" }));
  console.log("Rotation, concurrent limit, ownership and revocations passed");
}

async function verifyExpiry(service: SessionService) {
  const user = await fixture();
  const issue = () => service.issue(user._id, randomUUID(), "synthetic-mfa");
  const { token } = await issue();
  const filter = { tokenHash: digest(token) };
  // Backdate synthetic fixtures without changing the host clock or production code.
  const now = Date.now();
  const past = new Date(now - limits.idle * 2);
  const absolute = new Date(now + 120000);
  await Session.collection.updateOne(filter, {
    $set: {
      createdAt: past,
      lastActivityAt: new Date(now - 90000),
      absoluteExpiresAt: absolute,
      idleExpiresAt: new Date(now + 60000),
    },
  });
  const refreshed = await service.validate(token);
  assert.equal(refreshed?.idleExpiresAt.getTime(), absolute.getTime());
  await Session.collection.updateOne(filter, {
    $set: { lastActivityAt: past, idleExpiresAt: new Date(now - 1) },
  });
  assert.equal(await service.validate(token), null);
  assert.equal(await service.rotate(token, randomUUID()), null);
  await Session.collection.updateOne(filter, {
    $set: { absoluteExpiresAt: new Date(now - 1), idleExpiresAt: absolute },
  });
  assert.equal(await service.validate(token), null);

  const fresh = await issue();
  await Session.collection.updateOne(
    { tokenHash: digest(fresh.token) },
    { $unset: { assurance: "" } },
  );
  assert.equal(await service.validate(fresh.token), null);
  const active = await issue();
  await User.collection.updateOne(
    { _id: user._id },
    { $inc: { credentialVersion: 1 } },
  );
  assert.equal(await service.validate(active.token), null);
  const last = await issue();
  await User.collection.updateOne(
    { _id: user._id },
    { $set: { status: "suspended" } },
  );
  assert.equal(await service.validate(last.token), null);
  await assert.rejects(issue());
  await service.invalidate(user._id, "suspension", randomUUID());
  assert.equal(
    await Session.countDocuments({ userId: user._id, revokedAt: null }),
    0,
  );
  console.log("Expiry, assurance and version checks passed");
}

async function verifyResets(
  replica: string,
  owned: () => void,
  sessions: SessionService,
) {
  const account = await fixture();
  const email = account.email;
  const filter = { userId: account._id };
  const current = await sessions.issue(
    account._id,
    randomUUID(),
    "synthetic-mfa",
  );
  const delivered: string[] = [];
  let failDelivery = false;
  const resets = disposableResets(
    replica,
    owned,
    {
      async send(recipient, link) {
        assert.equal(recipient, email);
        assert.equal(link.origin, "https://example.test");
        delivered.push(link.hash.slice(1));
        if (failDelivery) throw new Error("Synthetic transport error");
      },
    },
    "https://example.test",
  );
  const request = (address = email) =>
    resets.request({ email: address }, randomUUID());
  const password = randomUUID();
  const consume = (token: string) =>
    resets.consume({ token, password }, randomUUID());
  const unknown = await request("missing@example.test");
  assert.deepEqual(await request("fixture-admin@example.test"), unknown);
  assert.equal(delivered.length, 0);
  failDelivery = true;
  assert.deepEqual(await request(), unknown);
  const failed = delivered.at(-1);
  assert(failed && !(await consume(failed)));
  failDelivery = false;
  assert.deepEqual(await request(), unknown);
  const expired = delivered.at(-1);
  assert(expired);
  const stored = await PasswordReset.collection.findOne({
    ...filter,
    tokenHash: digest(expired),
  });
  assert(stored && !JSON.stringify(stored).includes(expired));
  assert.equal(
    stored.expiresAt.getTime() - stored.createdAt.getTime(),
    limits.reset,
  );
  await PasswordReset.collection.updateOne(
    { _id: stored._id },
    { $set: { expiresAt: new Date(Date.now() - 1) } },
  );
  assert.equal(await consume(expired), false);
  await request();
  const previous = delivered.at(-1);
  await request();
  const token = delivered.at(-1);
  assert(previous && token && !(await consume(previous)));
  assert.equal(await consume(randomToken()), false);
  assert.equal(
    await resets.consume({ token, password: "short" }, randomUUID()),
    false,
  );

  const failure = mock.method(AuditLog.prototype, "save", async () => {
    throw new Error("Synthetic failure");
  });
  try {
    await assert.rejects(consume(token), /unavailable/);
    assert.equal(failure.mock.callCount(), 1);
  } finally {
    failure.mock.restore();
  }
  const before = await User.collection.findOne({ _id: account._id });
  assert(
    before &&
      before.passwordHash === account.passwordHash &&
      before.credentialVersion === 1,
  );
  assert(await sessions.validate(current.token));
  assert(
    await PasswordReset.exists({ tokenHash: digest(token), consumedAt: null }),
  );

  await User.collection.updateOne(
    { _id: account._id },
    { $set: { status: "suspended" } },
  );
  assert.equal(await consume(token), false);
  assert(
    await PasswordReset.exists({ tokenHash: digest(token), consumedAt: null }),
  );
  await User.collection.updateOne(
    { _id: account._id },
    { $set: { status: "active" } },
  );

  const outcomes = await Promise.all([consume(token), consume(token)]);
  assert.deepEqual(outcomes.sort(), [false, true]);
  assert.equal(await consume(token), false);
  const after = await User.collection.findOne({ _id: account._id });
  assert(
    after &&
      after.credentialVersion === 2 &&
      (await verifyPassword(after.passwordHash, password)),
  );
  assert.equal(await sessions.validate(current.token), null);
  assert.equal(await Session.countDocuments({ ...filter, revokedAt: null }), 0);
  const events = await AuditLog.find({
    resourceId: account._id,
    action: "users.reset_completed",
  });
  assert.equal(events.length, 1);
  for (const value of [password, email, token, digest(token)])
    assert(!JSON.stringify(events).includes(value));
  console.log("Synthetic delivery, single-use race and reset rollback passed");
}

export async function verifyLifecycle(replica: string, owned: () => void) {
  const sessions = disposableSessions(replica, owned);
  const user = await fixture();
  await verifyRotation(sessions, user._id);
  await verifyExpiry(sessions);
  await verifyResets(replica, owned, sessions);
}
