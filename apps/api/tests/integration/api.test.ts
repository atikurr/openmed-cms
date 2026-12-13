import express from "express";
import request from "supertest";
import { describe, afterEach, expect, it, vi } from "vitest";
import { z } from "zod";

import app from "../../src/app.js";
import * as database from "../../src/config/database.js";
import { logger } from "../../src/config/logger.js";
import { validate } from "../../src/middlewares/validate.middleware.js";
import { errorMiddleware } from "../../src/middlewares/error.middleware.js";
import { uuid } from "../helpers.js";

const api = request(app);
const health = "/api/v1/health";
const ready = health + "/ready";
const allowed = "https://example.test";

afterEach(() => {
  vi.mocked(database.isDatabaseConnected).mockRestore?.();
  vi.mocked(logger.error).mockRestore?.();
});

describe("Health and readiness", () => {
  it("serves health with security headers, no caching and a fresh trusted request ID", async () => {
    const first = await api
      .get(health)
      .set("X-Request-ID", "client")
      .expect(200)
      .expect("Cache-Control", "no-store")
      .expect("X-Frame-Options", "DENY")
      .expect("X-Content-Type-Options", "nosniff")
      .expect("Referrer-Policy", "no-referrer")
      .expect("Content-Security-Policy", /script-src 'none'/)
      .expect("X-Request-ID", uuid);
    expect(first.headers["x-powered-by"]).toBeUndefined();
    expect(first.body).toEqual({
      success: true,
      data: {
        service: "OpenMed API",
        status: "healthy",
        timestamp: expect.any(String),
      },
    });
    expect(new Date(first.body.data.timestamp).toISOString()).toBe(
      first.body.data.timestamp,
    );
    const second = await api.get(health).expect("X-Request-ID", uuid);
    expect(first.headers["x-request-id"]).not.toBe(
      second.headers["x-request-id"],
    );
  });

  it("returns 503 when disconnected and 200 with simulated database readiness", async () => {
    await api.get(ready).expect(503, {
      success: false,
      error: { code: "SERVICE_UNAVAILABLE", message: "Database is not ready." },
    });
    vi.spyOn(database, "isDatabaseConnected").mockReturnValue(true);
    await api
      .get(ready)
      .expect(200)
      .expect("Cache-Control", "no-store")
      .expect((res) => {
        expect(res.body).toEqual({
          success: true,
          data: {
            service: "OpenMed API",
            status: "ready",
            database: "connected",
            timestamp: expect.any(String),
          },
        });
      });
  });

  it("correlates an unexpected controller failure without leaking the error", async () => {
    vi.spyOn(database, "isDatabaseConnected").mockImplementation(() => {
      throw new Error("PRIVATE_SYNTHETIC");
    });
    const log = vi.spyOn(logger, "error");
    const res = await api.get(ready).expect(500).expect("X-Request-ID", uuid);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred.",
      },
    });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: res.headers["x-request-id"],
        statusCode: 500,
      }),
      "Application error",
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain("PRIVATE_SYNTHETIC");
  });
});

describe("Security and request validation", () => {
  it("enforces CORS before routing, including preflight", async () => {
    await api
      .get(health)
      .set("Origin", allowed)
      .expect(200)
      .expect("Access-Control-Allow-Origin", allowed)
      .expect("Access-Control-Allow-Credentials", "true");
    const denied = await api
      .get(health)
      .set("Origin", "https://denied.test")
      .expect(403);
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
    expect(denied.body.error.code).toBe("FORBIDDEN");
    await api
      .options(health)
      .set("Origin", allowed)
      .set("Access-Control-Request-Method", "GET")
      .expect(204)
      .expect("Access-Control-Allow-Origin", allowed)
      .expect("X-Request-ID", uuid);
  });

  it("returns a safe 404 and keeps documentation disabled in tests", async () => {
    for (const path of [
      "/api/v1/missing",
      "/api/v1/docs",
      "/api/v1/openapi.json",
    ]) {
      await api
        .get(path)
        .expect(404)
        .expect("Cache-Control", "no-store")
        .expect((res) => {
          expect(res.body).toEqual({
            success: false,
            error: {
              code: "NOT_FOUND",
              message: "The requested resource was not found.",
            },
          });
        });
    }
  });

  const invalidRequestCases = [
    ["application/json", "{private", "identity", 400, "BAD_REQUEST"],
    ["text/plain", "private", "identity", 415, "UNSUPPORTED_MEDIA_TYPE"],
    [
      "application/json",
      JSON.stringify({ private: "x".repeat(110000) }),
      "identity",
      413,
      "PAYLOAD_TOO_LARGE",
    ],
    ["application/json", "{}", "gzip", 415, "UNSUPPORTED_MEDIA_TYPE"],
  ] as const;

  it.each(invalidRequestCases)(
    "rejects invalid input case %# before routing",
    async (type, body, encoding, status, code) => {
      const res = await api
        .post(health)
        .set("Content-Type", type)
        .set("Content-Encoding", encoding)
        .send(body)
        .expect(status)
        .expect("Cache-Control", "no-store");
      expect(res.body).toEqual({
        success: false,
        error: { code, message: expect.any(String) },
      });
      expect(res.text).not.toContain("private");
    },
  );

  it("integrates validation and safe error responses without mounting a production route", async () => {
    const harness = express();
    harness.use(
      express.json(),
      validate({ body: z.object({ count: z.number() }) }),
    );
    harness.use(errorMiddleware);
    const res = await request(harness)
      .post("/")
      .send({ count: "PRIVATE_SYNTHETIC" })
      .expect(422);
    expect(res.body.error).toEqual({
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
      details: [{ field: "body.count", message: "Invalid field value." }],
    });
    expect(res.text).not.toContain("PRIVATE_SYNTHETIC");
  });
});
