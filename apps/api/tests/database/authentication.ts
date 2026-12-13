import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mock } from "node:test";

import { checkCredentials } from "../../src/modules/auth/auth.service.js";
import {
  AuditLog,
  LoginHistory,
} from "../../src/modules/auth/history.model.js";
import { User } from "../../src/modules/auth/identity.model.js";
import { verifyPassword } from "../../src/modules/auth/password.js";
import { prepareAdministrator } from "../../src/modules/auth/provisioning.js";

export async function verifyAuthentication(replica: string, owned: () => void) {
  const identity = {
    email: "fixture-admin@example.test",
    displayName: "Synthetic Administrator",
    password: randomBytes(32).toString("hex"),
    role: "super-admin",
    authorization: "disposable-only",
    activate: false,
    requestId: randomUUID(),
  };
  const filter = { email: identity.email };
  const prepare = (patch: Record<string, unknown> = {}) =>
    prepareAdministrator({ ...identity, ...patch }, replica, owned);

  await assert.rejects(
    prepareAdministrator(identity, "production", owned),
    /target/,
  );
  await assert.rejects(prepare({ role: "other" }), /Invalid/);
  await assert.rejects(prepare({ activate: true }), /Activation pending/);
  await assert.rejects(prepare({ authorization: "other" }), /Invalid/);
  await assert.rejects(prepare({ email: "outside@example.org" }), /Invalid/);
  assert.equal(await User.countDocuments(filter), 0);

  // Exercise rollback after the account insert by refusing the audit write.
  const failure = mock.method(AuditLog.prototype, "save", async () => {
    throw new Error("Synthetic audit failure");
  });
  try {
    await assert.rejects(prepare(), /preparation failed/);
    assert.equal(failure.mock.callCount(), 1);
    assert.equal(await User.countDocuments(filter), 0);
  } finally {
    failure.mock.restore();
  }

  assert.equal(await prepare(), "prepared");
  const account = await User.collection.findOne(filter);
  assert(account);
  assert.equal(account.status, "disabled");
  assert(await verifyPassword(account.passwordHash, identity.password));
  assert.equal(await prepare({ displayName: "Replacement" }), "existing");
  assert.deepEqual(await User.collection.findOne(filter), account);
  assert.equal(await User.countDocuments(filter), 1);
  assert.equal(
    await AuditLog.countDocuments({ requestId: identity.requestId }),
    1,
  );

  const input = { email: identity.email, password: identity.password };
  const failedRequest = randomUUID();
  const unavailableAudit = mock.method(AuditLog.prototype, "save", async () => {
    throw new Error("Synthetic audit failure");
  });
  try {
    assert.equal(await checkCredentials(input, failedRequest), "unavailable");
    assert.equal(unavailableAudit.mock.callCount(), 1);
    const filter = { requestId: failedRequest };
    assert.equal(await LoginHistory.countDocuments(filter), 0);
    assert.equal(await AuditLog.countDocuments(filter), 0);
  } finally {
    unavailableAudit.mock.restore();
  }
  assert.equal(await checkCredentials(input, randomUUID()), "denied");
  // The active credential fixture has no roles and is not an administrator.
  const email = "verification@example.test";
  await new User({
    email,
    displayName: "Synthetic Check",
    status: "active",
    passwordHash: account.passwordHash,
    passwordChangedAt: new Date(),
    emailVerifiedAt: new Date(),
  }).save();
  const requestId = randomUUID();
  assert.equal(
    await checkCredentials({ ...input, email }, requestId),
    "password-verified",
  );
  const history = await LoginHistory.findOne({ requestId }).orFail();
  const audit = await AuditLog.findOne({ requestId }).orFail();
  assert.equal(history.outcome, "failure");
  assert.equal(audit.outcome, "success");
  assert.equal(String(audit.resourceId), String(history._id));
  const events = JSON.stringify([history, audit]);
  for (const value of [identity.password, email, account.passwordHash])
    assert(!events.includes(value));
  console.log("Disabled provisioning and password-only verification passed");
}
