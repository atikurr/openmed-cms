import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import { TOTP } from "otpauth";
import request from "supertest";

import app, { createDisposableApplication } from "../../src/app.js";
import { principal } from "../../src/modules/auth/authorization.js";
import { sessionCookie } from "../../src/modules/auth/session.cookie.js";
import { atomic } from "../../src/modules/auth/session.repository.js";
import { allowed } from "../../src/modules/auth/permissions.js";

import { createCatalogActors } from "./catalog-actors.js";
import { verifyCatalog } from "./catalog.js";
import { verifyCatalogSecurity } from "./catalog-security.js";
import { verifyCatalogSessionSecurity } from "./catalog-session-security.js";
import { verifyPages } from "./pages.js";

const origin = "http://localhost:3000";
const base = "/api/v1/auth";

function cookiePair(response: request.Response, name: string) {
  const values = response.headers["set-cookie"];
  assert(Array.isArray(values));

  const cookie = values.find((value) => value.startsWith(name + "="));

  assert(cookie && /HttpOnly/.test(cookie) && /SameSite=Lax/.test(cookie));
  assert(!/Secure|Domain=/i.test(cookie.slice(cookie.indexOf(";"))));

  return cookie.split(";")[0] as string;
}

export async function verifyLocalApplication(
  replica: string,
  owned: () => void,
  identity: { email: string; password: string },
) {
  const config = {
    mode: "disposable",
    origin,
    version: 1,
    key: randomBytes(32),
  };

  await request(app).get("/api/v1/admin/pages").expect(404);
  await request(app).get("/api/v1/public/pages").expect(404);

  await request(app)
    .get(base + "/csrf")
    .expect(404);

  for (const patch of [
    { key: undefined },
    { mode: "production" },
    { version: 0 },
  ]) {
    await assert.rejects(
      createDisposableApplication({ ...config, ...patch }, replica, owned),
    );
  }

  await assert.rejects(createDisposableApplication(config, "invalid", owned));

  const client = request(
    await createDisposableApplication(config, replica, owned),
  );

  const preflight = await client
    .options(base + "/login")
    .set("Origin", origin)
    .set("Access-Control-Request-Method", "POST")
    .set("Access-Control-Request-Headers", "X-CSRF-Token")
    .expect(204);

  assert.equal(preflight.headers["access-control-allow-origin"], origin);

  assert.equal(preflight.headers["access-control-allow-credentials"], "true");

  assert.match(
    preflight.headers["access-control-allow-headers"] ?? "",
    /X-CSRF-Token/i,
  );

  await client
    .get(base + "/csrf")
    .set("Origin", "http://foreign.test")
    .expect(403);

  await client
    .post(base + "/login")
    .send("invalid")
    .expect(415);

  await client
    .post(base + "/login")
    .send({ text: "x".repeat(110000) })
    .expect(413);

  async function bootstrap(pair?: string) {
    const query = client.get(base + "/csrf").set("Origin", origin);

    if (pair) {
      query.set("Cookie", pair);
    }

    const response = await query.expect(200);

    assert(response.headers["x-request-id"]);

    assert.equal(response.headers["x-content-type-options"], "nosniff");

    assert.equal(response.headers["cache-control"], "no-store");

    return {
      Origin: origin,
      Cookie: pair ?? cookiePair(response, "openmed_dev_pre"),
      "X-CSRF-Token": String(response.body.data.csrfToken),
    };
  }

  const pre = await bootstrap();

  await client
    .post(base + "/login")
    .set({ ...pre, "X-CSRF-Token": "invalid" })
    .send(identity)
    .expect(403);

  const login = await client
    .post(base + "/login")
    .set(pre)
    .send(identity)
    .expect(202);

  assert(!login.headers["set-cookie"]);

  await client
    .get(base + "/me")
    .set(pre)
    .expect(401);

  const { id, proof, secret } = login.body.data;
  const totp = new TOTP({ secret });

  const enrolled = await client
    .post(base + "/mfa/enroll")
    .set(pre)
    .send({
      id,
      proof,
      code: totp.generate(),
    })
    .expect(200);

  assert.equal(enrolled.body.data.recoveryCodes.length, 6);

  assert.equal(enrolled.headers["cache-control"], "no-store");

  const first = await bootstrap(cookiePair(enrolled, "openmed_dev_session"));

  const me = await client
    .get(base + "/me")
    .set(first)
    .expect(200);

  assert.equal(me.body.data.permissions.length, 22);

  await verifyPages(client, first);

  // Provision independent MFA-verified actors within the
  // same guarded disposable application environment.
  const catalogActors = await createCatalogActors(replica, owned, config.key);

  // Exercise object-level authorization using independent
  // editor, reviewer and restricted-role sessions.
  await verifyCatalog(client, first, catalogActors);

  // Verify assignment, independent approval, revision
  // invalidation, embargo and privileged workflow access.
  await verifyCatalogSecurity(client, first, catalogActors, replica, owned);

  // Run account and session security checks after all other
  // catalog suites because this suite changes synthetic
  // account roles, account status and session validity.
  await verifyCatalogSessionSecurity(
    client,
    first,
    catalogActors,
    replica,
    owned,
  );

  const token = sessionCookie("development", origin).read(first.Cookie);

  assert(token);

  const actor = await atomic((transaction) => principal(token, transaction));

  assert(actor);

  assert.deepEqual(actor.permissions, me.body.data.permissions);

  assert(!me.text.includes(secret));

  assert(
    allowed(actor, "pages.edit", {
      resource: "pages",
      inScope: true,
    }),
  );

  assert(
    !allowed(actor, "settings.manage", {
      resource: "settings",
      inScope: true,
      publicSetting: false,
    }),
  );

  const restarted = request(
    await createDisposableApplication(config, replica, owned),
  );

  await restarted
    .post(base + "/logout")
    .set(first)
    .send({})
    .expect(403);

  const list = await client
    .get(base + "/sessions")
    .set(first)
    .expect(200);

  assert.equal(list.body.data[0].current, true);

  const sessionId = list.body.data[0].id;

  const revoked = await client
    .delete(base + "/sessions/" + sessionId)
    .set(first)
    .expect(200);

  await client
    .get(base + "/me")
    .set(first)
    .expect(401);

  assert(
    String(revoked.headers["set-cookie"]).includes("openmed_dev_session=;"),
  );

  await client.get("/api/v1/admin/pages").set(first).expect(401);

  for (const path of [
    "dashboard/summary",
    "catalog/services",
    "catalog/technologies",
    "catalog/market-access",
    "catalog/packages",
  ]) {
    await client
      .get("/api/v1/admin/" + path)
      .set(first)
      .expect(401);
  }

  const stale = await client
    .get(base + "/csrf")
    .set(first)
    .expect(403);

  assert(String(stale.headers["set-cookie"]).includes("openmed_dev_session=;"));

  const next = await bootstrap();

  const retry = await client
    .post(base + "/login")
    .set(next)
    .send(identity)
    .expect(202);

  assert(!retry.body.data.secret);

  const verified = await client
    .post(base + "/mfa/totp")
    .set(next)
    .send({
      ...retry.body.data,
      code: totp.generate({
        timestamp: Date.now() + 30000,
      }),
    })
    .expect(200);

  const active = await bootstrap(cookiePair(verified, "openmed_dev_session"));

  await client
    .post(base + "/logout")
    .set(active)
    .send({})
    .expect(200);

  await client
    .get(base + "/me")
    .set(active)
    .expect(401);

  console.log(
    "Express localhost CSRF, MFA, authorization, revocation and logout passed",
  );
}
