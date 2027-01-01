import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { request, type Server } from "node:http";
import { fileURLToPath } from "node:url";
import { mock } from "node:test";

import { authenticationFixture } from "../tests/authentication-fixture.js";

import {
  databaseFixture,
  simulateConnected,
} from "../tests/database-fixture.js";

const marker = "SYNTHETIC_PRIVATE_937";
const scenario = process.argv[2];

/* =========================================================
   REGRESSION PROBE
========================================================= */

async function probe() {
  const { logger } = await import("../src/config/logger.js");

  const err = Object.assign(new Error(marker), {
    code: marker,
  });

  if (scenario === "basic") {
    logger.info(
      {
        password: marker,
        token: marker,
        apiKey: marker,
        nested: {
          email: marker,
        },
        cookie: marker,
      },
      "Database connected",
    );

    logger.error({ err }, marker);

    return;
  }

  /* =======================================================
     ISOLATED DATABASE CONNECTION
  ======================================================= */

  const { default: mongoose } = await import("mongoose");

  let databaseUnavailable = scenario === "failure";

  // Install connection mocks before importing the application.
  // Never establish an actual MongoDB connection.
  mock.method(mongoose, "connect", async () => {
    if (databaseUnavailable) {
      throw err;
    }

    return simulateConnected(mongoose);
  });

  mock.method(mongoose, "disconnect", async () => {
    Reflect.deleteProperty(mongoose, "connection");
  });

  const { simulateRateLimitStorage } =
    await import("../tests/rate-limit-fixture.js");

  simulateRateLimitStorage();

  const { default: app } = await import("../src/app.js");

  /* =======================================================
     SIMULATED SERVER LIFECYCLE
  ======================================================= */

  if (scenario === "startup" || scenario === "failure") {
    const listen = app.listen.bind(app);

    let server: Server | undefined;

    mock.method(app, "listen", () => {
      server = listen(0, "127.0.0.1");

      server.once("listening", () =>
        setImmediate(() => process.emit("SIGTERM")),
      );

      return server;
    });

    await import("../src/server.js");

    return;
  }

  /* =======================================================
     LOCAL HTTP LOGGING PROBE
  ======================================================= */

  const { connectDatabase, disconnectDatabase } =
    await import("../src/config/database.js");

  // Establish a simulated, verified database connection.
  await connectDatabase();

  const server = app.listen(0, "127.0.0.1");

  await once(server, "listening");

  try {
    const address = server.address();

    assert.ok(address && typeof address !== "string");

    const base = "http://127.0.0.1:" + address.port + "/api/v1";

    const headers = {
      authorization: "Bearer " + marker,
      cookie: "sid=" + marker,
      "x-api-key": marker,
      "x-request-id": marker,
    };

    const health = await fetch(base + "/health?token=" + marker, {
      headers,
    });

    assert.equal(health.status, 200);

    await health.text();

    process.stderr.write(String(health.headers.get("x-request-id")));

    const rejected = await fetch(base + "/" + marker, {
      method: "POST",

      headers: {
        "content-type": "application/json",
      },

      body: JSON.stringify({
        password: marker,
        email: marker,
      }),
    });

    assert.equal(rejected.status, 404);

    await rejected.text();

    const blocked = await fetch(base + "/health", {
      headers: {
        Origin: "https://blocked.test",
      },
    });

    assert.equal(blocked.status, 403);

    await blocked.text();

    // Simulate database availability loss and verify fail-closed behavior.
    databaseUnavailable = true;

    await disconnectDatabase();

    const ready = await fetch(base + "/health/ready");

    assert.equal(ready.status, 503);

    await ready.text();

    // Restore the simulated connection for the HTTP abort probe.
    databaseUnavailable = false;

    await connectDatabase();

    // Disconnect while the JSON parser is waiting for the remaining bytes.
    const partial = request(base + "/health", {
      method: "POST",

      headers: {
        "content-type": "application/json",
        "content-length": "100",
      },
    });

    partial.on("error", () => {});

    const received = once(server, "request");

    partial.write("{");

    const [, response] = await received;

    const closed = once(response, "close");

    partial.destroy();

    await closed;
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });

    await disconnectDatabase();
  }
}

/* =========================================================
   ISOLATED REGRESSION PROCESS
========================================================= */

function run(mode: string, name = "basic", level?: string, expected = 0) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,

    NODE_ENV: mode,

    LOG_LEVEL: level,

    DOTENV_CONFIG_PATH: fileURLToPath(import.meta.url) + ".missing",

    CLIENT_URL: "https://example.test",

    PORT: "5000",

    VERCEL: undefined,

    NODE_V8_COVERAGE: undefined,

    API_DOCS_ENABLED: undefined,

    ...databaseFixture(mode, marker),

    ...authenticationFixture(mode),
  };

  const result = spawnSync(
    process.execPath,

    ["--import", "tsx", fileURLToPath(import.meta.url), name],

    {
      env,
      encoding: "utf8",
      timeout: 20000,
    },
  );

  if (result.error) {
    throw result.error;
  }

  const output = result.stdout + result.stderr;

  assert.ok(
    ![
      marker,
      "mongodb://",
      "mongodb+srv://",
      "authorization",
      "cookie",
      "password",
      "apiKey",
      env["OPENMED_MFA_KEY"],
    ].some((value) => value && output.includes(value)),

    "Sensitive output",
  );

  assert.equal(result.status, expected, result.stderr);

  return result;
}

/* =========================================================
   STRUCTURED LOG PARSING
========================================================= */

function records(output: string) {
  return output
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
}

/* =========================================================
   REGRESSION EXECUTION
========================================================= */

if (scenario) {
  await probe();
} else {
  /* =======================================================
     01. LOGGING CONFIGURATION AND SAFE OUTPUT
  ======================================================= */

  assert.equal(run("test").stdout, "");

  const development = records(run("development").stdout);

  assert.equal(development.length, 2);

  assert.deepEqual(
    development.map((row) => row.level),
    [30, 50],
  );

  assert.deepEqual(
    development.map((row) => row.msg),
    ["Database connected", "Application event"],
  );

  assert.deepEqual(development[1].err, {
    code: "UNKNOWN",
  });

  for (const row of development) {
    assert.ok(Number.isFinite(row.time));

    assert.ok(
      !(
        "password" in row ||
        "token" in row ||
        "apiKey" in row ||
        "cookie" in row ||
        "nested" in row
      ),
    );
  }

  const invalid = run("production", "basic", marker, 1);

  assert.deepEqual(JSON.parse(invalid.stderr).fields, ["LOG_LEVEL"]);

  const filtered = records(run("production", "basic", "warn").stdout);

  assert.equal(filtered.length, 1);

  assert.deepEqual(filtered[0].err, {
    code: "UNKNOWN",
  });

  assert.equal(filtered[0].level, 50);

  assert.equal(filtered[0].msg, "Application event");

  console.log(
    "[PASS] Test silence, structured JSON, validation, filtering and safe errors",
  );

  /* =======================================================
     02. HTTP LOGGING AND REQUEST CORRELATION
  ======================================================= */

  const http = run("production", "http");

  const httpRecords = records(http.stdout);

  const entries = httpRecords.filter((row) =>
    ["HTTP completed", "HTTP failed", "HTTP aborted"].includes(row.msg),
  );

  const databaseRecords = httpRecords.filter((row) =>
    [
      "Database connected and verified",
      "Database disconnected",
      "Database connection failed",
    ].includes(row.msg),
  );

  assert.deepEqual(
    databaseRecords.map((row) => row.msg),
    [
      "Database connected and verified",
      "Database disconnected",
      "Database connection failed",
      "Database connected and verified",
      "Database disconnected",
    ],
  );

  assert.deepEqual(
    entries.map((row) => row.statusCode),
    [200, 404, 403, 503, undefined],
  );

  assert.deepEqual(
    entries.map((row) => row.level),
    [30, 40, 40, 50, 40],
  );

  assert.equal(entries[0].requestId, http.stderr);

  assert.equal(entries[0].route, "/api/v1/health");

  assert.equal(entries[1].route, "unclassified");

  assert.equal(entries[1].method, "POST");

  assert.equal(entries[4].msg, "HTTP aborted");

  assert.equal(new Set(entries.map((row) => row.requestId)).size, 5);

  for (const row of entries) {
    assert.match(row.requestId, /^[a-f0-9-]{36}$/);

    assert.ok(row.durationMs >= 0);

    assert.ok(
      !("req" in row || "res" in row || "headers" in row || "body" in row),
    );
  }

  console.log(
    "[PASS] JSON, correlation, status levels, rejection, abort and sensitive data exclusion",
  );

  /* =======================================================
     03. SERVER LIFECYCLE LOGGING
  ======================================================= */

  const startup = records(run("production", "startup").stdout);

  assert.deepEqual(
    startup.map((row) => row.msg),

    [
      "Database connecting",
      "Database connected and verified",
      "Server listening",
      "Shutdown started",
      "HTTP server closed",
      "Database disconnected",
      "Shutdown complete",
    ],
  );

  const failure = records(run("production", "failure", undefined, 1).stdout);

  assert.equal(failure[1].msg, "Database connection failed");

  assert.deepEqual(failure[1].err, {
    code: "UNKNOWN",
  });

  assert.equal(failure[2].msg, "Startup failed");

  console.log(
    "[PASS] Server lifecycle and simulated database success and failure",
  );
}
