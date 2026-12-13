import { randomUUID } from "node:crypto";

import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import app from "../../src/app.js";
import { errorMiddleware } from "../../src/middlewares/error.middleware.js";
import { requestIdMiddleware } from "../../src/middlewares/request-id.middleware.js";
import { randomToken } from "../../src/modules/auth/auth.tokens.js";
import { lifecycleRouter } from "../../src/modules/auth/lifecycle.routes.js";
import { sessionCookie } from "../../src/modules/auth/session.cookie.js";
import { sessionMiddleware } from "../../src/modules/auth/session.middleware.js";

const production = sessionCookie("production", "https://example.test");
const development = sessionCookie("development", "http://localhost:3000");
const token = randomToken();
const cookieHeader = "__Host-openmed_session=" + token;
const revoke = vi.fn(async () => 1);
const sendRequest = vi.fn(async () => ({ accepted: true }) as const);
const consume = vi.fn(async () => true);

function harness() {
  const application = express();
  application.use(requestIdMiddleware, express.json());
  application.use(
    lifecycleRouter({ revoke }, production, { request: sendRequest, consume }),
  );
  application.use(errorMiddleware);
  return application;
}

describe("Cookie transport", () => {
  const deadline = new Date(Date.now() + 120000);
  const session = {
    id: "fixture",
    createdAt: new Date(),
    lastActivityAt: new Date(),
    idleExpiresAt: new Date(Date.now() + 300000),
    absoluteExpiresAt: deadline,
  };

  it("caps an HTTP-only host cookie at the absolute deadline", async () => {
    const server = express();
    server.get(
      "/",
      sessionMiddleware({ validate: async () => session }, production),
      (_req, res) => {
        res.json(res.locals.session);
      },
    );
    const result = await request(server)
      .get("/")
      .set("Cookie", cookieHeader)
      .expect(200);
    const header = String(result.headers["set-cookie"]);
    expect(header).toContain(cookieHeader);
    expect(header).toContain("Path=/");
    expect(header).toContain("HttpOnly");
    expect(header).toContain("Secure");
    expect(header).toContain("SameSite=Lax");
    expect(header).toContain("Expires=" + deadline.toUTCString());
    expect(header).not.toContain("Domain=");
    expect(result.text).not.toContain(token);
  });

  it("uses a separate insecure transport name only on local development HTTP", async () => {
    const server = express();
    server.get("/", (_req, res) => {
      development.write(res, token, session);
      res.end();
    });
    const result = await request(server).get("/").expect(200);
    const header = String(result.headers["set-cookie"]);
    expect(header).toContain("openmed_dev_session=");
    expect(header).toContain("HttpOnly");
    expect(header).not.toContain("Secure");
    expect(header).not.toContain("__Host-");
  });

  it("never writes a cookie past the server's idle deadline", async () => {
    const server = express();
    server.get("/", (_req, res) => {
      production.write(res, token, { ...session, idleExpiresAt: new Date(0) });
      res.end();
    });
    server.use(errorMiddleware);
    const response = await request(server).get("/").expect(500);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.text).not.toContain(token);
  });

  it("clears the development name without changing transport attributes", async () => {
    const server = express();
    server.get("/", (_req, res) => {
      development.clear(res);
      res.end();
    });
    const response = await request(server).get("/").expect(200);
    const cleared = String(response.headers["set-cookie"]);
    expect(cleared).toContain("openmed_dev_session=;");
    expect(cleared).toContain("Path=/");
    expect(cleared).toContain("HttpOnly");
    expect(cleared).toContain("SameSite=Lax");
    expect(cleared).not.toContain("Secure");
    expect(cleared).not.toContain("Domain=");
  });

  it("rejects invalid sessions and fails closed during outages", async () => {
    const server = express();
    const validate = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("Synthetic failure"));
    server.get(
      "/",
      sessionMiddleware({ validate }, production),
      (_req, res) => {
        res.sendStatus(200);
      },
    );
    server.use(errorMiddleware);
    await request(server).get("/").set("Cookie", cookieHeader).expect(401);
    const response = await request(server)
      .get("/")
      .set("Cookie", cookieHeader)
      .expect(500);
    expect(response.text).not.toContain("Synthetic failure");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });
});

describe("Unpublished authentication routes", () => {
  it("never reports successful logout when revocation fails", async () => {
    revoke.mockRejectedValueOnce(new Error("Synthetic database outage"));
    const response = await request(harness())
      .post("/logout")
      .set("Cookie", cookieHeader)
      .send({})
      .expect(500);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.text).not.toContain("Synthetic database outage");
    expect(response.body.success).toBe(false);
  });

  it.each([
    "login",
    "logout",
    "logout-all",
    "forgot-password",
    "reset-password",
  ])("leaves %s unmounted", async (path) => {
    await request(app)
      .post("/api/v1/auth/" + path)
      .send({})
      .expect(404);
  });

  it.each([
    ["logout", "current"],
    ["logout-all", "all"],
  ])("revokes and clears %s", async (path, scope) => {
    const result = await request(harness())
      .post("/" + path)
      .set("Cookie", cookieHeader)
      .send({})
      .expect(200);
    expect(revoke).toHaveBeenCalledWith(
      token,
      scope,
      result.headers["x-request-id"],
    );
    const cleared = String(result.headers["set-cookie"]);
    expect(cleared).toContain("__Host-openmed_session=;");
    expect(cleared).toContain("1970");
    expect(cleared).toContain("Secure");
    expect(cleared).toContain("HttpOnly");
    expect(cleared).toContain("SameSite=Lax");
    expect(cleared).toContain("Path=/");
    expect(cleared).not.toContain("Domain=");
    expect(result.text).not.toContain(token);
    const repeated = await request(harness())
      .post("/" + path)
      .send({})
      .expect(200);
    expect(repeated.body).toEqual(result.body);
  });

  it("keeps delivery private, clears after reset and throttles repeated requests", async () => {
    const server = harness();
    const input = { email: "sample@example.test" };
    const receipt = await request(server)
      .post("/forgot-password")
      .send(input)
      .expect(202);
    expect(receipt.text).not.toContain(input.email);
    const reset = await request(server)
      .post("/reset-password")
      .send({ token, password: randomUUID() })
      .expect(200);
    expect(reset.text).not.toContain(token);
    expect(String(reset.headers["set-cookie"])).toContain("1970");
    await request(server)
      .post("/reset-password")
      .send({ token, password: "short" })
      .expect(400);
    expect(consume).toHaveBeenCalledTimes(1);
    for (let attempt = 0; attempt < 2; attempt++)
      await request(server).post("/forgot-password").send(input).expect(202);
    await request(server).post("/forgot-password").send(input).expect(429);
  });
});
