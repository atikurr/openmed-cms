import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixtures = vi.hoisted(() => ({
  guard: vi.fn(),
  disposableGuard: vi.fn(),
  localAuthentication: vi.fn(),
}));

vi.mock("../../src/modules/auth/disposable.js", () => ({
  disposableGuard: fixtures.disposableGuard,
}));

vi.mock("../../src/modules/auth/local.js", () => ({
  localAuthentication: fixtures.localAuthentication,
}));

import app, { createDisposableApplication } from "../../src/app.js";

import { securityConfig } from "../../src/config/security.js";

const healthPath = "/api/v1/health";

const replica = "isolated-00000000-0000-4000-8000-000000000001";

const configuration = {
  mode: "disposable",
  origin: "http://localhost:3000",
  key: Buffer.alloc(32, 1),
  version: 1,
};

function prepareFixtures() {
  fixtures.guard.mockReset();
  fixtures.disposableGuard.mockReset();
  fixtures.localAuthentication.mockReset();

  fixtures.disposableGuard.mockReturnValue(fixtures.guard);

  fixtures.localAuthentication.mockImplementation(() => express.Router());
}

async function createTestApplication() {
  return createDisposableApplication(configuration, replica, () => undefined);
}

afterEach(() => {
  fixtures.guard.mockReset();
  fixtures.disposableGuard.mockReset();
  fixtures.localAuthentication.mockReset();
});

describe("Disposable global rate-limit isolation", () => {
  it("preserves the normal global and authentication policies", () => {
    expect(securityConfig.rateLimit.global.limit).toBe(100);

    expect(securityConfig.rateLimit.global.windowMs).toBe(15 * 60 * 1000);

    expect(securityConfig.rateLimit.auth.limit).toBe(10);

    expect(securityConfig.rateLimit.auth.windowMs).toBe(15 * 60 * 1000);

    expect(securityConfig.proxy.trustProxy).toBe(false);
  });

  it("rejects disposable application creation outside the test environment", async () => {
    prepareFixtures();

    vi.stubEnv("NODE_ENV", "production");

    await expect(createTestApplication()).rejects.toThrow(
      "Local authentication unavailable",
    );

    expect(fixtures.disposableGuard).not.toHaveBeenCalled();

    expect(fixtures.localAuthentication).not.toHaveBeenCalled();
  });

  it("rejects application creation when the ownership boundary fails", async () => {
    prepareFixtures();

    fixtures.disposableGuard.mockImplementation(() => {
      throw new Error("Disposable target required");
    });

    await expect(createTestApplication()).rejects.toThrow(
      "Disposable target required",
    );

    expect(fixtures.localAuthentication).not.toHaveBeenCalled();
  });

  it("checks ownership before constructing the local authentication router", async () => {
    prepareFixtures();

    fixtures.guard.mockImplementation(() => {
      throw new Error("Disposable ownership lost");
    });

    await expect(createTestApplication()).rejects.toThrow(
      "Disposable ownership lost",
    );

    expect(fixtures.localAuthentication).not.toHaveBeenCalled();
  });

  it("propagates local authentication configuration rejection", async () => {
    prepareFixtures();

    fixtures.localAuthentication.mockImplementation(() => {
      throw new Error("Invalid local authentication configuration");
    });

    await expect(
      createDisposableApplication(
        {
          mode: "invalid",
        },
        replica,
        () => undefined,
      ),
    ).rejects.toThrow("Invalid local authentication configuration");

    expect(fixtures.guard).toHaveBeenCalled();
  });

  it("revalidates disposable ownership during requests", async () => {
    prepareFixtures();

    const disposable = await createTestApplication();

    fixtures.guard.mockClear();

    await request(disposable).get(healthPath).expect(200);

    expect(fixtures.guard).toHaveBeenCalledTimes(1);

    fixtures.guard.mockImplementation(() => {
      throw new Error("Disposable ownership lost");
    });

    const response = await request(disposable).get(healthPath);

    expect(response.status).toBeGreaterThanOrEqual(400);

    expect(response.body.success).not.toBe(true);

    expect(fixtures.guard).toHaveBeenCalledTimes(2);
  });

  it("keeps the normal application independent of the disposable request budget", async () => {
    prepareFixtures();

    const disposable = await createTestApplication();

    const normalApi = request(app);
    const disposableApi = request(disposable);

    for (let index = 0; index < 100; index++) {
      await normalApi.get(healthPath).expect(200);
    }

    await normalApi.get(healthPath).expect(429);

    for (let index = 0; index < 101; index++) {
      await disposableApi.get(healthPath).expect(200);
    }

    await normalApi.get(healthPath).expect(429);
  }, 30000);

  it("uses a finite independent budget for each disposable application", async () => {
    prepareFixtures();

    const first = await createTestApplication();
    const second = await createTestApplication();

    const firstApi = request(first);
    const secondApi = request(second);

    for (let index = 0; index < 1000; index++) {
      await firstApi.get(healthPath).expect(200);
    }

    const rejected = await firstApi
      .get(healthPath)
      .expect(429)
      .expect("Retry-After", /^\d+$/)
      .expect("Cache-Control", "no-store");

    expect(rejected.body).toEqual({
      success: false,
      error: {
        code: "TOO_MANY_REQUESTS",
        message: expect.any(String),
      },
    });

    await secondApi.get(healthPath).expect(200);

    await firstApi.get(healthPath).expect(429);
  }, 60000);
});
