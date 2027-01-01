import express from "express";
import { rateLimit } from "express-rate-limit";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { cloudinaryDeliveryConfig } from "../../src/config/cloudinary.config.js";
import { AppError } from "../../src/errors/app.error.js";
import { errorMiddleware } from "../../src/middlewares/error.middleware.js";
import { requestIdMiddleware } from "../../src/middlewares/request-id.middleware.js";
import { randomToken } from "../../src/modules/auth/auth.tokens.js";
import { csrfProtection } from "../../src/modules/auth/csrf.js";
import { CsrfToken } from "../../src/modules/auth/csrf.model.js";
import { sessionCookie } from "../../src/modules/auth/session.cookie.js";
import { RateLimitCounter } from "../../src/modules/rate-limit/rate-limit.model.js";
import { MongoRateLimitStore } from "../../src/modules/rate-limit/rate-limit.store.js";

const origin = "https://example.test";

const privateMarker = "SYNTHETIC_PRIVATE_STORAGE_FAILURE";

const unavailableMessage = "Service is temporarily unavailable.";

function harness() {
  const server = express();

  server.use(requestIdMiddleware);

  return server;
}

function syntheticFailure() {
  return new Error(privateMarker);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("Service unavailable HTTP responses", () => {
  it("preserves operational 503 errors and hides internal messages", async () => {
    const server = harness();

    server.get("/probe", () => {
      throw new AppError(privateMarker, {
        statusCode: 503,
        code: "SERVICE_UNAVAILABLE",
        isOperational: true,
      });
    });

    server.use(errorMiddleware);

    const result = await request(server).get("/probe").expect(503);

    expect(result.body.error).toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: unavailableMessage,
    });

    expect(result.headers["cache-control"]).toBe("no-store");

    expect(result.text).not.toContain(privateMarker);
  });

  it("does not expose unexpected internal errors", async () => {
    const server = harness();

    server.get("/probe", () => {
      throw syntheticFailure();
    });

    server.use(errorMiddleware);

    const result = await request(server).get("/probe").expect(500);

    expect(result.body.error).toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    });

    expect(result.headers["cache-control"]).toBe("no-store");

    expect(result.text).not.toContain(privateMarker);
  });

  it("does not treat non-operational 503 errors as public operational errors", async () => {
    const server = harness();

    server.get("/probe", () => {
      throw new AppError(privateMarker, {
        statusCode: 503,
        code: "SERVICE_UNAVAILABLE",
        isOperational: false,
      });
    });

    server.use(errorMiddleware);

    const result = await request(server).get("/probe").expect(500);

    expect(result.body.error).toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    });

    expect(result.text).not.toContain(privateMarker);
  });
});

describe("Cloudinary configuration failure", () => {
  it("returns a sanitized HTTP 503 for invalid configuration", async () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", privateMarker);

    const server = harness();

    server.get("/media", (_req, res) => {
      res.json(cloudinaryDeliveryConfig());
    });

    server.use(errorMiddleware);

    const result = await request(server).get("/media").expect(503);

    expect(result.body.error).toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: unavailableMessage,
    });

    expect(result.headers["cache-control"]).toBe("no-store");

    expect(result.text).not.toContain(privateMarker);
    expect(result.text).not.toContain("Invalid media configuration.");
  });
});

describe("MongoDB rate limiter storage failure", () => {
  it("fails closed and returns HTTP 503 when storage is unavailable", async () => {
    const storage = vi
      .spyOn(RateLimitCounter.collection, "findOneAndUpdate")
      .mockRejectedValue(syntheticFailure());

    const protectedHandler = vi.fn();

    const server = harness();

    server.use(
      rateLimit({
        windowMs: 60_000,
        limit: 10,
        store: new MongoRateLimitStore("isolated-storage-failure"),
        passOnStoreError: false,
        skipSuccessfulRequests: false,
        skipFailedRequests: false,
      }),
    );

    server.get("/protected", (_req, res) => {
      protectedHandler();

      res.sendStatus(204);
    });

    server.use(errorMiddleware);

    const result = await request(server).get("/protected").expect(503);

    expect(storage).toHaveBeenCalledTimes(1);

    expect(protectedHandler).not.toHaveBeenCalled();

    expect(result.body.error).toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: unavailableMessage,
    });

    expect(result.headers["cache-control"]).toBe("no-store");

    expect(result.text).not.toContain(privateMarker);
  });
});

describe("CSRF storage failure", () => {
  it("does not issue tokens or cookies when storage is unavailable", async () => {
    const storage = vi
      .spyOn(CsrfToken.collection, "updateOne")
      .mockRejectedValue(syntheticFailure());

    const cookie = sessionCookie("test", origin);

    const csrf = csrfProtection(origin, cookie, async () => true);

    const server = harness();

    server.get("/csrf", csrf.issue);

    server.use(errorMiddleware);

    const result = await request(server)
      .get("/csrf")
      .set("Origin", origin)
      .set("Sec-Fetch-Site", "same-origin")
      .expect(503);

    expect(storage).toHaveBeenCalledTimes(1);

    expect(result.body.error).toMatchObject({
      code: "CSRF_STORAGE_UNAVAILABLE",
      message: unavailableMessage,
    });

    expect(result.headers["cache-control"]).toBe("no-store");

    expect(result.headers["set-cookie"]).toBeUndefined();

    expect(result.body.data).toBeUndefined();

    expect(result.text).not.toContain(privateMarker);
    expect(result.text).not.toContain("csrfToken");
  });

  it("blocks protected requests when CSRF token lookup fails", async () => {
    const storage = vi.spyOn(CsrfToken, "findOne").mockImplementation(() => {
      throw syntheticFailure();
    });

    const protectedHandler = vi.fn();

    const cookie = sessionCookie("test", origin);

    const csrf = csrfProtection(origin, cookie, async () => true);

    const server = harness();

    server.post("/protected", csrf.protect("session"), (_req, res) => {
      protectedHandler();

      res.sendStatus(204);
    });

    server.use(errorMiddleware);

    const result = await request(server)
      .post("/protected")
      .set("Origin", origin)
      .set("Sec-Fetch-Site", "same-origin")
      .set("Cookie", "__Host-openmed_session=" + randomToken())
      .set("X-CSRF-Token", randomToken())
      .expect(503);

    expect(storage).toHaveBeenCalledTimes(1);

    expect(protectedHandler).not.toHaveBeenCalled();

    expect(result.body.error).toMatchObject({
      code: "CSRF_STORAGE_UNAVAILABLE",
      message: unavailableMessage,
    });

    expect(result.headers["cache-control"]).toBe("no-store");

    expect(result.text).not.toContain(privateMarker);
  });

  it("rejects untrusted requests before accessing CSRF storage", async () => {
    const storage = vi
      .spyOn(CsrfToken.collection, "updateOne")
      .mockRejectedValue(syntheticFailure());

    const cookie = sessionCookie("test", origin);

    const csrf = csrfProtection(origin, cookie, async () => true);

    const server = harness();

    server.get("/csrf", csrf.issue);

    server.use(errorMiddleware);

    const result = await request(server)
      .get("/csrf")
      .set("Origin", "https://untrusted.example.test")
      .set("Sec-Fetch-Site", "cross-site")
      .expect(403);

    expect(storage).not.toHaveBeenCalled();

    expect(result.body.error.code).toBe("CSRF_VALIDATION_FAILED");

    expect(result.headers["set-cookie"]).toBeUndefined();

    expect(result.text).not.toContain(privateMarker);
  });
});
