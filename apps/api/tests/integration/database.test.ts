import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authenticationFixture } from "../authentication-fixture.js";
import { databaseFixture } from "../database-fixture.js";

const ready = "/api/v1/health/ready";

const productionDatabase = "openmed_cms_production";

const productionHost = "openmed-regression.mongodb.net";

/* =========================================================
   ISOLATED ENVIRONMENT
========================================================= */

function configureEnvironment(mode: "test" | "production"): void {
  const values: NodeJS.ProcessEnv = {
    ...databaseFixture(mode),
    ...authenticationFixture(mode),

    NODE_ENV: mode,
    CLIENT_URL: "https://example.test",
    LOG_LEVEL: "silent",
    PORT: "5000",

    VERCEL: undefined,
    API_DOCS_ENABLED: undefined,
  };

  for (const [key, value] of Object.entries(values)) {
    vi.stubEnv(key, value);
  }
}

/* =========================================================
   SIMULATED DATABASE CONNECTION
========================================================= */

function handle(
  name: string,
  databaseName: string = name,
  readyState: number = 0,
) {
  const client = {
    options: {
      srvHost: productionHost,
      tls: true,
      tlsInsecure: false,
      tlsAllowInvalidCertificates: false,
      tlsAllowInvalidHostnames: false,
      rejectUnauthorized: true,
    },
  };

  const connection = {
    readyState,
    name,
    db: {
      databaseName,
    },
    getClient: () => client,
  };

  vi.spyOn(mongoose, "connection", "get").mockReturnValue(
    connection as unknown as mongoose.Connection,
  );

  const connect = vi.spyOn(mongoose, "connect").mockImplementation(async () => {
    connection.readyState = 1;

    return mongoose;
  });

  const disconnect = vi
    .spyOn(mongoose, "disconnect")
    .mockImplementation(async () => {
      connection.readyState = 0;
    });

  return {
    connection,
    client,
    connect,
    disconnect,
  };
}

/* =========================================================
   TEST ISOLATION AND CLEANUP
========================================================= */

beforeEach(() => {
  vi.resetModules();

  configureEnvironment("test");

  vi.spyOn(mongoose, "connect").mockImplementation(async () => {
    throw new Error("Live database access is disabled in tests");
  });

  vi.spyOn(mongoose, "disconnect").mockResolvedValue(undefined);
});

afterEach(() => {
  // Restore the original Mongoose connection before
  // clearing registered models.
  vi.restoreAllMocks();

  // Clear only the local Mongoose model registry.
  // This does not delete MongoDB collections or documents.
  mongoose.deleteModel(/.+/);

  vi.unstubAllEnvs();

  vi.resetModules();

  // Preserve the global protection against live connections.
  vi.spyOn(mongoose, "connect").mockImplementation(async () => {
    throw new Error("Live database access is disabled in tests");
  });
});

/* =========================================================
   PRODUCTION DATABASE SECURITY
========================================================= */

describe("Production database security", () => {
  it("uses strict production TLS and disables implicit database writes", async () => {
    configureEnvironment("production");

    vi.stubEnv("MONGODB_MAX_POOL_SIZE", "8");
    vi.stubEnv("MONGODB_MIN_POOL_SIZE", "2");
    vi.stubEnv("MONGODB_CONNECT_TIMEOUT_MS", "3000");
    vi.stubEnv("MONGODB_SERVER_SELECTION_TIMEOUT_MS", "4000");

    const { connect, connection } = handle(productionDatabase);

    const { env } = await import("../../src/config/env.js");

    const { connectDatabase, isDatabaseConnected } =
      await import("../../src/config/database.js");

    expect(env.NODE_ENV).toBe("production");

    expect(isDatabaseConnected()).toBe(false);

    await connectDatabase();

    expect(connect).toHaveBeenCalledExactlyOnceWith(env.MONGODB_URI, {
      dbName: productionDatabase,

      serverSelectionTimeoutMS: 4000,
      connectTimeoutMS: 3000,

      maxPoolSize: 8,
      minPoolSize: 2,

      tls: true,
      tlsInsecure: false,
      tlsAllowInvalidCertificates: false,
      tlsAllowInvalidHostnames: false,

      autoIndex: false,
      autoCreate: false,
    });

    expect(connection.readyState).toBe(1);

    expect(isDatabaseConnected()).toBe(true);

    await connectDatabase();

    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("rejects an unapproved production host before connecting", async () => {
    configureEnvironment("production");

    vi.stubEnv("OPENMED_EXPECTED_MONGODB_HOST", "unapproved.mongodb.net");

    const { connect } = handle(productionDatabase);

    const { connectDatabase, isDatabaseConnected } =
      await import("../../src/config/database.js");

    await expect(connectDatabase()).rejects.toThrow(
      "Database connection failed",
    );

    expect(connect).not.toHaveBeenCalled();

    expect(isDatabaseConnected()).toBe(false);
  });

  it("rejects an unexpected connected production database", async () => {
    configureEnvironment("production");

    const { connect, disconnect } = handle(productionDatabase, "unexpected");

    const { connectDatabase, isDatabaseConnected } =
      await import("../../src/config/database.js");

    await expect(connectDatabase()).rejects.toThrow(
      "Database connection failed",
    );

    expect(connect).toHaveBeenCalledOnce();

    expect(disconnect).toHaveBeenCalledOnce();

    expect(isDatabaseConnected()).toBe(false);
  });

  it("rejects an insecure connected production client", async () => {
    configureEnvironment("production");

    const { client, connect, disconnect } = handle(productionDatabase);

    client.options.tlsAllowInvalidCertificates = true;

    const { connectDatabase, isDatabaseConnected } =
      await import("../../src/config/database.js");

    await expect(connectDatabase()).rejects.toThrow(
      "Database connection failed",
    );

    expect(connect).toHaveBeenCalledOnce();

    expect(disconnect).toHaveBeenCalledOnce();

    expect(isDatabaseConnected()).toBe(false);
  });

  it("rechecks production client security after startup", async () => {
    configureEnvironment("production");

    const { client } = handle(productionDatabase);

    const { connectDatabase, isDatabaseConnected } =
      await import("../../src/config/database.js");

    await connectDatabase();

    expect(isDatabaseConnected()).toBe(true);

    client.options.tlsInsecure = true;

    expect(isDatabaseConnected()).toBe(false);
  });

  it("rechecks the approved production target after startup", async () => {
    configureEnvironment("production");

    handle(productionDatabase);

    const { connectDatabase, isDatabaseConnected } =
      await import("../../src/config/database.js");

    await connectDatabase();

    expect(isDatabaseConnected()).toBe(true);

    vi.stubEnv("OPENMED_EXPECTED_MONGODB_HOST", "unexpected.mongodb.net");

    expect(isDatabaseConnected()).toBe(false);
  });
});

/* =========================================================
   DATABASE IDENTITY AND READINESS
========================================================= */

describe("Database identity and readiness", () => {
  it("shares concurrent database connection attempts", async () => {
    const { env } = await import("../../src/config/env.js");

    const { connect } = handle(env.MONGODB_DB_NAME);

    const { connectDatabase, isDatabaseConnected } =
      await import("../../src/config/database.js");

    await Promise.all([
      connectDatabase(),
      connectDatabase(),
      connectDatabase(),
    ]);

    expect(connect).toHaveBeenCalledTimes(1);

    expect(isDatabaseConnected()).toBe(true);
  });

  it.each(["name", "databaseName"] as const)(
    "disconnects on identity mismatch in %s",
    async (field) => {
      // Initialize application models before replacing
      // the active Mongoose connection.
      const { default: app } = await import("../../src/app.js");

      const { env } = await import("../../src/config/env.js");

      const expected = env.MONGODB_DB_NAME;

      const { connect, disconnect } = handle(
        field === "name" ? "other" : expected,
        field === "databaseName" ? "other" : expected,
      );

      const { logger } = await import("../../src/config/logger.js");

      const info = vi.spyOn(logger, "info");

      const { connectDatabase, isDatabaseConnected } =
        await import("../../src/config/database.js");

      await expect(connectDatabase()).rejects.toThrow(
        "Database connection failed",
      );

      expect(connect).toHaveBeenCalledOnce();

      expect(disconnect).toHaveBeenCalledOnce();

      expect(info).not.toHaveBeenCalled();

      expect(isDatabaseConnected()).toBe(false);

      await request(app).get(ready).expect(503);
    },
  );

  it("rechecks database identity after startup and stays live on readiness loss", async () => {
    const { default: app } = await import("../../src/app.js");

    const { env } = await import("../../src/config/env.js");

    const { connection } = handle(env.MONGODB_DB_NAME);

    const { connectDatabase, isDatabaseConnected } =
      await import("../../src/config/database.js");

    await connectDatabase();

    expect(isDatabaseConnected()).toBe(true);

    await request(app).get(ready).expect(200);

    connection.db.databaseName = "unexpected";

    expect(isDatabaseConnected()).toBe(false);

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

/* =========================================================
   FAILURE HANDLING AND DISCONNECTION
========================================================= */

describe("Failure handling and disconnection", () => {
  it("sanitizes driver failures before logging or propagating them", async () => {
    const marker = "SYNTHETIC_PRIVATE";

    const raw = new Error(marker, {
      cause: new Error(marker),
    });

    const { env } = await import("../../src/config/env.js");

    const { connect, disconnect } = handle(env.MONGODB_DB_NAME);

    const { logger } = await import("../../src/config/logger.js");

    const log = vi.spyOn(logger, "error");

    const { connectDatabase, disconnectDatabase } =
      await import("../../src/config/database.js");

    connect.mockRejectedValueOnce(raw);

    const failure = await connectDatabase().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);

    if (!(failure instanceof Error)) {
      throw new Error("Expected a sanitized database error.");
    }

    expect(failure.message).toBe("Database connection failed");

    expect(failure.cause).toBeUndefined();

    expect(log).toHaveBeenCalledWith(
      { err: failure },
      "Database connection failed",
    );

    expect(failure.stack).not.toContain(marker);

    disconnect.mockRejectedValueOnce(raw);

    await expect(disconnectDatabase()).rejects.toThrow(
      /^Database disconnection failed$/,
    );
  });

  it("disconnects safely and reports unavailable after shutdown", async () => {
    const { default: app } = await import("../../src/app.js");

    const { env } = await import("../../src/config/env.js");

    const { disconnect } = handle(env.MONGODB_DB_NAME, env.MONGODB_DB_NAME, 1);

    const { disconnectDatabase, isDatabaseConnected } =
      await import("../../src/config/database.js");

    expect(isDatabaseConnected()).toBe(true);

    await disconnectDatabase();

    expect(disconnect).toHaveBeenCalledOnce();

    expect(isDatabaseConnected()).toBe(false);

    await request(app).get(ready).expect(503);
  });
});
