import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mock } from "node:test";

import express from "express";
import { TOTP } from "otpauth";
import request from "supertest";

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
  provisionFixture,
} from "../../src/modules/auth/operator.js";
import { sessionCookie } from "../../src/modules/auth/session.cookie.js";
import { atomic } from "../../src/modules/auth/session.repository.js";
import { disposableSessions } from "../../src/modules/auth/session.service.js";

const origin = "https://example.test";
const cookie = sessionCookie("test", origin);
type Mfa = ReturnType<typeof disposableMfa>;

function otp(secret: string, offset = 0) {
  return new TOTP({ secret }).generate({
    timestamp: Date.now() + offset * 30000,
  });
}

async function httpEnrollment(
  mfa: Mfa,
  sessions: ReturnType<typeof disposableSessions>,
  identity: { email: string; password: string },
) {
  // Load test-only environment before any module importing dotenv.
  await import("../environment.js");
  process.env.CLIENT_URL = "http://localhost:3000";
  const { adminRouter } =
    await import("../../src/modules/auth/admin.routes.js");
  const { requestIdMiddleware } =
    await import("../../src/middlewares/request-id.middleware.js");
  const { errorMiddleware } =
    await import("../../src/middlewares/error.middleware.js");
  const app = express();
  app.use(
    requestIdMiddleware,
    express.json(),
    adminRouter(mfa, sessions, cookie, origin),
    errorMiddleware,
  );
  const client = request(app);
  const pre = await client.get("/csrf").set("Origin", origin).expect(200);
  const headers = {
    Origin: origin,
    Cookie: String(pre.headers["set-cookie"]).split(";")[0] ?? "",
    "X-CSRF-Token": pre.body.data.csrfToken,
  };
  await client.post("/login").send(identity).expect(403);
  const start = await client
    .post("/login")
    .set(headers)
    .send(identity)
    .expect(202);
  assert(!start.headers["set-cookie"]);
  assert.equal(start.headers["cache-control"], "no-store");
  const { id, proof, secret } = start.body.data;
  assert(secret);
  await client.get("/me").set(headers).expect(401);
  const payload = { id, proof, code: otp(secret) };
  await client
    .post("/mfa/enroll")
    .set({ ...headers, Origin: "https://foreign.test" })
    .send(payload)
    .expect(403);
  const completed = await client
    .post("/mfa/enroll")
    .set(headers)
    .send(payload)
    .expect(200);
  assert.equal(completed.headers["cache-control"], "no-store");
  const setCookies = completed.headers["set-cookie"];
  assert(Array.isArray(setCookies));
  const pair = setCookies
    .find((value) => value.startsWith("__Host-openmed_session="))
    ?.split(";")[0];
  const token = cookie.read(pair);
  assert(token && pair && !completed.text.includes(token));
  const me = await client.get("/me").set("Cookie", pair).expect(200);
  assert.equal(me.body.data.permissions.length, 22);
  assert(!me.text.includes(secret));
  const csrf = await client
    .get("/csrf")
    .set("Cookie", pair)
    .set("Origin", origin)
    .expect(200);
  const active = {
    Origin: origin,
    Cookie: pair,
    "X-CSRF-Token": csrf.body.data.csrfToken,
  };
  await client
    .post("/logout")
    .set({ ...active, "X-CSRF-Token": headers["X-CSRF-Token"] })
    .send({})
    .expect(403);
  await client.get("/sessions").set(active).expect(200);
  await client
    .post("/mfa/regenerate")
    .set({ ...active, Origin: "null" })
    .send({})
    .expect(403);
  await client.post("/logout").set(active).send({}).expect(200);
  await client.post("/logout").set(active).send({}).expect(403);
  await client.get("/me").set(active).expect(401);
  return {
    secret: String(secret),
    codes: completed.body.data.recoveryCodes as string[],
    code: payload.code,
  };
}

async function authenticationRaces(
  mfa: Mfa,
  sessions: ReturnType<typeof disposableSessions>,
  identity: { email: string; password: string },
) {
  const { secret, codes, code } = await httpEnrollment(mfa, sessions, identity);
  const user = await User.findOne({ email: identity.email }).orFail();
  const stored = await MfaCredential.collection.findOne({ userId: user._id });
  assert(stored && stored.state === "verified" && codes.length === 6);
  for (const value of [secret, ...codes])
    assert(!JSON.stringify(stored).includes(value));
  const browser = randomToken();
  const begin = async () => {
    const challenge = await mfa.begin(identity, browser, randomUUID());
    assert(challenge && !challenge.secret);
    return { id: challenge.id, proof: challenge.proof };
  };
  const exhausted = await begin();
  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal(
      await mfa.finish(
        { ...exhausted, code: "bad" },
        browser,
        "totp",
        randomUUID(),
      ),
      null,
    );
  }
  assert.equal(
    await mfa.finish(
      { ...exhausted, code: codes[1] },
      browser,
      "recovery",
      randomUUID(),
    ),
    null,
  );
  const timedOut = await begin();
  await MfaCredential.collection.updateOne(
    { userId: user._id },
    { $set: { challengeExpiresAt: new Date(0) } },
  );
  assert.equal(
    await mfa.finish(
      { ...timedOut, code: codes[1] },
      browser,
      "recovery",
      randomUUID(),
    ),
    null,
  );

  const first = await begin();
  const finish = (value: string) =>
    mfa.finish({ ...first, code: value }, browser, "totp", randomUUID());
  assert.equal(await finish(code), null);
  const next = otp(secret, 1);
  const winners = await Promise.all([finish(next), finish(next)]);
  assert.equal(winners.filter(Boolean).length, 1);
  const pending = await begin();
  const recover = () =>
    mfa.finish(
      { ...pending, code: codes[0] },
      browser,
      "recovery",
      randomUUID(),
    );
  const recovered = await Promise.all([recover(), recover()]);
  assert.equal(recovered.filter(Boolean).length, 1);
  const retry = await begin();
  assert.equal(
    await mfa.finish(
      { ...retry, code: codes[0] },
      browser,
      "recovery",
      randomUUID(),
    ),
    null,
  );
  const used = recovered.find(Boolean);
  assert(used);
  assert.equal(
    await mfa.regenerate(used.issued.token, next, randomUUID()),
    null,
  );
  // Revoke pending challenges by advancing the synthetic account version.
  await User.collection.updateOne(
    { _id: user._id },
    { $inc: { credentialVersion: 1 } },
  );
  assert.equal(
    await mfa.finish(
      { ...retry, code: codes[1] },
      browser,
      "recovery",
      randomUUID(),
    ),
    null,
  );
  assert.equal(await sessions.validate(used.issued.token), null);
  return user._id;
}

export async function verifyBatchC(replica: string, owned: () => void) {
  const mfa = disposableMfa(replica, owned, mfaVault(randomBytes(32), 1));
  const sessions = disposableSessions(replica, owned);
  const changes = accountChanges(replica, owned);
  const prepare = async () => {
    const identity = {
      email: randomUUID() + "@example.test",
      password: randomUUID(),
    };
    const provision = () =>
      provisionFixture(
        replica,
        owned,
        {
          email: identity.email,
          displayName: "Synthetic Operator",
          requestId: randomUUID(),
          authorization: "disposable-only",
          activate: true,
        },
        async () => identity.password,
      );
    assert.equal(await provision(), "created");
    assert.equal(await provision(), "existing");
    return identity;
  };
  await applyFixturePlan(replica, owned);
  await applyFixturePlan(replica, owned);
  assert.equal(
    await AuditLog.countDocuments({ action: "roles.grants_applied" }),
    6,
  );
  const failure = mock.method(AuditLog.prototype, "save", async () => {
    throw new Error("Simulated");
  });
  const count = await User.countDocuments();
  try {
    await assert.rejects(prepare(), /unavailable/);
    assert.equal(failure.mock.callCount(), 1);
    assert.equal(await User.countDocuments(), count);
  } finally {
    failure.mock.restore();
  }
  const first = await prepare();
  const firstId = await authenticationRaces(mfa, sessions, first);
  console.log("HTTP, CSRF, TOTP and recovery races passed");
  const root = await Role.findOne({ slug: "super-admin" }).orFail();
  const admin = await Role.findOne({ slug: "administrator" }).orFail();
  const authorize = async () => {
    const identity = await prepare();
    const browser = randomToken();
    const pending = await mfa.begin(identity, browser, randomUUID());
    assert(pending?.secret);
    const result = await mfa.finish(
      { id: pending.id, proof: pending.proof, code: otp(pending.secret) },
      browser,
      "enroll",
      randomUUID(),
    );
    assert(result);
    const actor = await atomic((transaction) =>
      principal(result.issued.token, transaction),
    );
    assert(actor && actor.permissions.length === 22);
    return {
      id: (await User.findOne({ email: identity.email }).orFail())._id,
      token: result.issued.token,
      secret: pending.secret,
      codes: result.codes,
    };
  };
  const changed = await authorize();
  const left = await authorize();
  assert(await changes(left.token, changed.id, [admin._id], randomUUID()));
  assert.equal(await sessions.validate(changed.token), null);
  assert.equal(await atomic((tx) => principal(changed.token, tx)), null);
  const right = await authorize();
  assert(!(await changes(left.token, left.id, [root._id], randomUUID())));
  assert(await changes(left.token, firstId, [admin._id], randomUUID()));
  const competing = await Promise.all([
    changes(left.token, right.id, "disable", randomUUID()),
    changes(right.token, left.id, "disable", randomUUID()),
  ]);
  assert.equal(competing.filter(Boolean).length, 1);
  assert.equal(
    await User.countDocuments({ roleIds: root._id, status: "active" }),
    1,
  );
  const survivor = competing[0] ? left : right;
  assert(
    !(await changes(survivor.token, survivor.id, "disable", randomUUID())),
  );
  const regenerated = await mfa.regenerate(
    survivor.token,
    otp(survivor.secret, 1),
    randomUUID(),
  );
  assert(regenerated && regenerated.length === 6);
  assert(!(await sessions.validate(survivor.token)));
  const factor = await MfaCredential.findOne({ userId: survivor.id })
    .select("+recoveryCodes")
    .orFail();
  assert(factor.recoveryCodes?.length === 6);
  assert.equal(
    await Session.countDocuments({ userId: survivor.id, revokedAt: null }),
    0,
  );
  const { verifyLocalApplication } = await import("./local-application.js");
  await verifyLocalApplication(replica, owned, await prepare());

  const editor = new Role({ slug: "proofreader", name: "Proofreader" });
  // Grant exactly pages.read, independent of MongoDB result order.
  const pagePermission = await Permission.findOne({
    key: "pages.read",
  }).orFail();
  editor.set("permissionIds", [pagePermission._id]);
  await editor.save();
  assert(await atomic((tx) => resolveRoles([editor._id], tx)));
  editor.disabledAt = new Date();
  await editor.save();
  assert.equal(await atomic((tx) => resolveRoles([editor._id], tx)), null);
  editor.disabledAt = undefined;
  editor.deletedAt = new Date();
  await editor.save();
  assert.equal(await atomic((tx) => resolveRoles([editor._id], tx)), null);
  const custom = await new Role({
    slug: "custom",
    name: "Custom",
    permissionIds: root.permissionIds,
  }).save();
  assert.equal(await atomic((tx) => resolveRoles([custom._id], tx)), null);
  assert(
    await AuditLog.exists({ action: "users.assign_roles", outcome: "denied" }),
  );
  console.log(
    "Concurrent privilege invariants and recovery regeneration passed",
  );
}
