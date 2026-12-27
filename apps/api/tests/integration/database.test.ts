
import mongoose from "mongoose";
import request from "supertest";
import { describe, afterEach, expect, it, vi } from "vitest";

import app from "../../src/app.js";
import { env } from "../../src/config/env.js";

import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseConnected,
} from "../../src/config/database.js";

import { logger } from "../../src/config/logger.js";

const expected = env.MONGODB_DB_NAME;
const original = { ...env };
const ready = "/api/v1/health/ready";

function handle(name: string, databaseName: string) {
  const connection = {
    readyState: 1,
    name,
    db: { databaseName },
  };

  vi.spyOn(mongoose, "connection", "get").mockReturnValue(
    connection as mongoose.Connection,
  );

  return connection;
}

afterEach(() => {
  Object.assign(env, original);

  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.resetModules();

  Reflect.deleteProperty(mongoose, "connection");
});

describe("Database identity and readiness", () => {
  it("uses the existing connection and disables implicit production writes", async () => {
    Object.assign(env, {
      NODE_ENV: "production",
      MONGODB_DB_NAME: "openmed_production",
      MONGODB_URI:
        "mongodb://127.0.0.1:1/openmed_production",
      MONGODB_MAX_POOL_SIZE: 8,
      MONGODB_MIN_POOL_SIZE: 2,
      MONGODB_CONNECT_TIMEOUT_MS: 3000,
      MONGODB_SERVER_SELECTION_TIMEOUT_MS: 4000,
    });

    const connection = handle(
      env.MONGODB_DB_NAME,
      env.MONGODB_DB_NAME,
    );

    // Force the application to establish a new connection.
    connection.readyState = 0;

    vi.spyOn(mongoose, "connect").mockImplementationOnce(
      async () => {
        connection.readyState = 1;
        return mongoose;
      },
    );

    await connectDatabase();

    expect(mongoose.connect).toHaveBeenCalledExactlyOnceWith(
      env.MONGODB_URI,
      {
        dbName: "openmed_production",
        tls: true,
        autoIndex: false,
        autoCreate: false,
        maxPoolSize: 8,
        minPoolSize: 2,
        connectTimeoutMS: 3000,
        serverSelectionTimeoutMS: 4000,
      },
    );
  });

  const identityMismatchCases = [
    ["other", expected],
    [expected, "other"],
  ];

  it.each(identityMismatchCases)(
    "disconnects on identity mismatch and never declares success %#",
    async (name, databaseName) => {
      handle(name, databaseName);

      const info = vi.spyOn(logger, "info");

      vi.spyOn(mongoose, "connect").mockResolvedValueOnce(
        mongoose,
      );

      const close = vi
        .spyOn(mongoose, "disconnect")
        .mockResolvedValue(undefined);

      await expect(connectDatabase()).rejects.toThrow(
        "Database connection failed",
      );

      expect(close).toHaveBeenCalledOnce();
      expect(info).not.toHaveBeenCalled();
      expect(isDatabaseConnected()).toBe(false);

      await request(app).get(ready).expect(503);
    },
  );

  it("rechecks the database name after startup and stays live on readiness loss", async () => {
    const connection = handle(expected, expected);

    vi.spyOn(mongoose, "connect").mockResolvedValueOnce(
      mongoose,
    );

    await connectDatabase();

    await request(app).get(ready).expect(200);

    connection.db.databaseName = "unexpected";

    await request(app)
      .get(ready)
      .expect(503, {
        success: false,
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Database is not ready.",
        },
      });

    await request(app).get("/api/v1/health").expect(200);
  });
});

describe("Failure handling and disconnection", () => {
  it("sanitizes driver failures before logging or propagating them", async () => {
    const marker = "SYNTHETIC_PRIVATE";

    const raw = new Error(marker, {
      cause: new Error(marker),
    });

    const log = vi.spyOn(logger, "error");

    vi.spyOn(mongoose, "connect").mockRejectedValueOnce(
      raw,
    );

    const failure = await connectDatabase().catch(
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe(
      "Database connection failed",
    );

    expect((failure as Error).cause).toBeUndefined();

    expect(log).toHaveBeenCalledWith(
      { err: failure },
      "Database connection failed",
    );

    expect((failure as Error).stack).not.toContain(marker);

    vi.spyOn(mongoose, "disconnect").mockRejectedValueOnce(
      raw,
    );

    await expect(disconnectDatabase()).rejects.toThrow(
      /^Database disconnection failed$/,
    );
  });

  it("disconnects safely and reports unavailable after shutdown", async () => {
    const connection = handle(expected, expected);

    const close = vi
      .spyOn(mongoose, "disconnect")
      .mockImplementation(async () => {
        connection.readyState = 0;
      });

    expect(isDatabaseConnected()).toBe(true);

    await disconnectDatabase();

    expect(close).toHaveBeenCalledOnce();
    expect(isDatabaseConnected()).toBe(false);

    await request(app).get(ready).expect(503);
  });
});
