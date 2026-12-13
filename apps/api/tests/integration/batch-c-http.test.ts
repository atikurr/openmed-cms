import { randomUUID } from "node:crypto";

import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import app, { createDisposableApplication } from "../../src/app.js";
import { errorMiddleware } from "../../src/middlewares/error.middleware.js";
import { requestIdMiddleware } from "../../src/middlewares/request-id.middleware.js";
import {
  adminRouter,
  requirePermission,
} from "../../src/modules/auth/admin.routes.js";
import { randomToken } from "../../src/modules/auth/auth.tokens.js";
import { principal } from "../../src/modules/auth/authorization.js";
import { csrfProtection } from "../../src/modules/auth/csrf.js";
import { sessionCookie } from "../../src/modules/auth/session.cookie.js";

vi.mock("../../src/modules/auth/authorization.js", () => ({
  principal: vi.fn(),
}));
vi.mock("../../src/modules/auth/session.repository.js", () => ({
  atomic: (work: () => Promise<unknown>) => work(),
}));

const origin = "https://example.test";
const cookie = sessionCookie("test", origin);
const token = randomToken();
const sessionPair = "__Host-openmed_session=" + token;
const actor = {
  id: randomUUID(),
  roles: ["support-agent"],
  permissions: ["leads.read" as const],
  recent: true,
};
const session = {
  id: "a".repeat(24),
  createdAt: new Date(),
  lastActivityAt: new Date(),
  idleExpiresAt: new Date(Date.now() + 600000),
  absoluteExpiresAt: new Date(Date.now() + 1200000),
};

function harness() {
  vi.mocked(principal).mockResolvedValue(actor);
  const sessions = {
    validate: vi.fn(async () => session),
    list: vi.fn(async () => [session]),
    revoke: vi.fn(async () => 1),
  };
  const mfa = {
    begin: vi.fn(async () => ({
      proof: randomToken(),
      id: session.id,
      secret: undefined,
    })),
    finish: vi.fn(async () => ({
      issued: { ...session, token },
      codes: undefined,
    })),
    regenerate: vi.fn(async () => [randomToken()]),
  };
  const server = express();
  server.use(
    requestIdMiddleware,
    express.json(),
    adminRouter(mfa, sessions, cookie, origin),
    errorMiddleware,
  );
  return { client: request(server), sessions, mfa };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("Local activation boundary", () => {
  it("rejects production before requesting a database capability", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const owned = vi.fn();
    await expect(
      createDisposableApplication({}, "invalid", owned),
    ).rejects.toThrow("Local authentication unavailable");
    expect(owned).not.toHaveBeenCalled();
  });

  it("refuses an alternate HTTP origin even with development cookies", () => {
    const alternate = "http://localhost:3001";
    const development = sessionCookie("development", alternate);
    expect(() =>
      csrfProtection(alternate, development, async () => true),
    ).toThrow("Invalid origin");
  });

  it("rejects pre-authentication state after a router restart", async () => {
    const bootstrap = await harness()
      .client.get("/csrf")
      .set("Origin", origin)
      .expect(200);
    const restarted = harness();
    await restarted.client
      .post("/login")
      .set({
        Origin: origin,
        Cookie: String(bootstrap.headers["set-cookie"]).split(";")[0] ?? "",
        "X-CSRF-Token": bootstrap.body.data.csrfToken,
      })
      .send({})
      .expect(403);
    expect(restarted.mfa.begin).not.toHaveBeenCalled();
  });
});

describe("Synchronizer tokens", () => {
  it.each([
    "",
    "null",
    "https://example.test:443",
    "https://example.test.evil",
    "http://example.test",
  ])("denies missing or untrusted origin %#", async (value) => {
    const { client } = harness();
    const result = await client.get("/csrf").set("Origin", value).expect(403);
    expect(result.body.error.code).toBe("CSRF_VALIDATION_FAILED");
    expect(result.headers["set-cookie"]).toBeUndefined();
  });
  it("rejects wildcard configuration", () => {
    expect(() => csrfProtection("*", cookie, async () => true)).toThrow();
  });
  it("binds login and MFA to the browser without accepting pre-session access", async () => {
    const { client, mfa } = harness();
    const bootstrap = await client
      .get("/csrf")
      .set("Origin", origin)
      .expect(200);
    const headers = {
      Cookie: String(bootstrap.headers["set-cookie"]).split(";")[0] ?? "",
      Origin: origin,
      "X-CSRF-Token": bootstrap.body.data.csrfToken,
    };
    await client.get("/me").set(headers).expect(401);
    await client.post("/login").set("Origin", origin).send({}).expect(403);
    await client
      .post("/mfa/enroll")
      .set({ ...headers, "X-CSRF-Token": randomToken() })
      .send({})
      .expect(403);
    expect(mfa.finish).not.toHaveBeenCalled();
    const pending = await client
      .post("/login")
      .set(headers)
      .send({})
      .expect(202);
    expect(pending.headers["set-cookie"]).toBeUndefined();
    const completed = await client
      .post("/mfa/totp")
      .set(headers)
      .send({})
      .expect(200);
    expect(completed.headers["cache-control"]).toBe("no-store");
    expect(completed.text).not.toContain(token);
    expect(String(completed.headers["set-cookie"])).toContain(sessionPair);
    await client.post("/mfa/recovery").set(headers).send({}).expect(403);
  });
  it("rejects cross-session, stale and revoked tokens before logout", async () => {
    const { client, sessions } = harness();
    const issue = () =>
      client
        .get("/csrf")
        .set("Origin", origin)
        .set("Cookie", sessionPair)
        .expect(200);
    const first = await issue();
    const headers = {
      Cookie: sessionPair,
      Origin: origin,
      "X-CSRF-Token": first.body.data.csrfToken,
    };
    const second = await issue();
    await client.post("/logout").set(headers).send({}).expect(403);
    headers["X-CSRF-Token"] = second.body.data.csrfToken;
    await client
      .post("/logout")
      .set({ ...headers, Cookie: "__Host-openmed_session=" + randomToken() })
      .send({})
      .expect(403);
    vi.mocked(principal).mockResolvedValueOnce(null);
    await client.post("/logout").set(headers).send({}).expect(403);
    expect(sessions.revoke).not.toHaveBeenCalled();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 601000);
    await client.post("/logout").set(headers).send({}).expect(403);
  });
  it("permits only bound session changes and protects regeneration", async () => {
    const { client, sessions } = harness();
    const csrf = await client
      .get("/csrf")
      .set("Origin", origin)
      .set("Cookie", sessionPair)
      .expect(200);
    const headers = {
      Cookie: sessionPair,
      Origin: origin,
      "X-CSRF-Token": csrf.body.data.csrfToken,
    };
    await client.get("/me").set(headers).expect(200);
    await client.get("/sessions").set(headers).expect(200);
    await client
      .delete("/sessions/" + session.id)
      .set(headers)
      .expect(200);
    expect(sessions.revoke).toHaveBeenCalledWith(
      token,
      { ownedId: session.id },
      expect.any(String),
    );
    await client
      .post("/mfa/regenerate")
      .set("Cookie", sessionPair)
      .send({})
      .expect(403);
    await client
      .post("/mfa/regenerate")
      .set(headers)
      .send({ code: "123456" })
      .expect(200);
    await client.post("/logout-all").set(headers).send({}).expect(200);
  });
});

describe("Object authorization", () => {
  it("uses server-side assignment even if the body claims access", async () => {
    const server = express();
    server.use(express.json(), (_req, res, next) => {
      res.locals.actor = actor;
      next();
    });
    server.post(
      "/resource",
      requirePermission("leads.read", async () => ({
        resource: "leads",
        inScope: true,
        assignedTo: "different",
      })),
      (_req, res) => {
        res.sendStatus(204);
      },
    );
    server.use(errorMiddleware);
    const result = await request(server)
      .post("/resource")
      .send({ assignedTo: actor.id, permissions: ["users.manage"] })
      .expect(403);
    expect(result.body.error.code).toBe("INSUFFICIENT_PERMISSIONS");
  });
  it("allows a server-resolved assigned lead", async () => {
    const server = express();
    server.use((_req, res, next) => {
      res.locals.actor = actor;
      next();
    });
    server.get(
      "/resource",
      requirePermission("leads.read", async () => ({
        resource: "leads",
        inScope: true,
        assignedTo: actor.id,
      })),
      (_req, res) => {
        res.sendStatus(204);
      },
    );
    await request(server).get("/resource").expect(204);
  });
  it("keeps incomplete security routes out of the real API", async () => {
    for (const path of ["csrf", "me", "sessions"])
      await request(app)
        .get("/api/v1/auth/" + path)
        .expect(404);
    for (const path of ["enroll", "totp", "recovery", "regenerate", "remove"])
      await request(app)
        .post("/api/v1/auth/mfa/" + path)
        .send({})
        .expect(404);
  });
});
