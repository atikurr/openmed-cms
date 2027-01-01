
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statfsSync,
  writeFileSync,
} from "node:fs";
import { freemem } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import mongoose from "mongoose";

import { verifyAuthentication } from "./authentication.js";
import { verifyBatchC } from "./batch-c.js";
import { verifyLifecycle } from "./lifecycle.js";
import {
  installManifest,
  verifyConstraints,
  verifyExpiration,
  verifyModels,
  verifyTransactions,
} from "./persistence.js";
import { verifySeeds } from "./seeds.js";

const port = 37017;
const database = "openmed_isolated";
const endpoint = `mongodb://127.0.0.1:${port}/${database}`;
const runId = randomUUID();
const replica = "isolated-" + runId;
const host = "localhost:" + port;
const root = resolve("../../.turbo/mongo840");
const binary = join(root, "mongod.exe");
const directory = join(root, runId);
const keyFile = join(directory, "key");
const systemRoot = process.env.SystemRoot;
const childEnvironment = { SystemRoot: systemRoot };

const options = {
  directConnection: true,
  maxPoolSize: 3,
  serverSelectionTimeoutMS: 3000,
  connectTimeoutMS: 2500,
  socketTimeoutMS: 15000,
};

const MongoClient = mongoose.mongo.MongoClient;

function listeners() {
  assert(systemRoot);

  return execFileSync(
    join(systemRoot, "System32", "netstat.exe"),
    ["-ano", "-p", "tcp"],
    {
      encoding: "utf8",
      windowsHide: true,
      env: childEnvironment,
    },
  )
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter(
      (fields) =>
        fields[1]?.endsWith(":" + port) &&
        fields[3] === "LISTENING",
    );
}

function resources() {
  const disk = statfsSync(root);

  assert(disk.bavail * disk.bsize > 5 * 2 ** 30);
  assert(freemem() > 1.5 * 2 ** 30);
}

async function waitUntil(ready: () => Promise<boolean>) {
  const deadline = Date.now() + 45000;

  do {
    if (await ready()) return;
    await sleep(500);
  } while (Date.now() < deadline);

  throw new Error("Readiness timeout");
}

function describeError(error: unknown): void {
  if (error instanceof Error) {
    console.error("FULL TEST ERROR:", error);

    console.error("ERROR DETAILS:", {
      name: error.name,
      message: error.message,
      stack: error.stack,
      cause: error.cause,
      ...(error instanceof mongoose.mongo.MongoServerError
        ? {
            mongoCode: error.code,
            mongoCodeName: error.codeName,
          }
        : {}),
    });

    return;
  }

  console.error("FULL TEST ERROR:", error);
  console.error("ERROR TYPE:", typeof error);
}

async function run() {
  assert.equal(process.platform, "win32");

  const manual =
    process.env.npm_lifecycle_event === "review:manual";

  if (manual) {
    assert(process.stdin.isTTY && process.stdout.isTTY);
  }

  const browser =
    manual ||
    [
      "test:full-stack",
      "test:pages",
      "test:catalog:programs",
      "test:catalog:services",
      "test:catalog:roles",
      "test:catalog:restricted",
    ].includes(process.env.npm_lifecycle_event ?? "");

  assert.deepEqual(process.argv.slice(2), ["--disposable"]);
  assert(!process.env.NODE_ENV || process.env.NODE_ENV === "test");
  assert(!process.env.MONGODB_URI && !process.env.MONGODB_DB_NAME);

  process.env.NODE_ENV = "test";

  assert.equal(realpathSync(root), root);

  assert.equal(
    createHash("sha256")
      .update(readFileSync(binary))
      .digest("hex"),
    "5dbbe39532f8b6d7b97159b918c283ab0ddb86f09a2c836b10bab2b01fff7da0",
  );

  resources();
  assert.equal(listeners().length, 0);

  const secret = () => randomBytes(48).toString("base64");

  const setup = {
    username: "setup",
    password: secret(),
  };

  const app = {
    username: "fixture",
    password: secret(),
  };

  const bootstrap = new MongoClient(endpoint, options);

  const admin = new MongoClient(endpoint, {
    ...options,
    auth: setup,
    authSource: "admin",
    replicaSet: replica,
  });

  let safeToRemove = true;

  mkdirSync(directory);

  const inode = lstatSync(directory, {
    bigint: true,
  }).ino;

  function ownedStorage() {
    assert.equal(realpathSync(directory), directory);

    assert.equal(
      lstatSync(directory, { bigint: true }).ino,
      inode,
    );
  }

  try {
    writeFileSync(keyFile, secret(), { flag: "wx" });

    const server = spawn(
      binary,
      [
        "--dbpath",
        directory,
        "--replSet",
        replica,
        "--keyFile",
        keyFile,
        "--bind_ip",
        "127.0.0.1",
        "--port",
        String(port),
        "--wiredTigerCacheSizeGB",
        "0.25",
        "--setParameter",
        "diagnosticDataCollectionEnabled=false",
      ],
      {
        env: childEnvironment,
        windowsHide: true,
        stdio: "ignore",
      },
    );

    safeToRemove = false;

    let childFailed = false;

    server.on("error", (error) => {
      childFailed = true;
      console.error("MongoDB child process error:", error);
    });

    const closed = new Promise<void>((resolveClose) => {
      server.once("close", () => {
        safeToRemove = true;
        resolveClose();
      });
    });

    let stopping = false;

    const interrupt = () => {
      stopping = true;
      server.kill();
    };

    process.once("SIGINT", interrupt);
    process.once("SIGTERM", interrupt);

    function owned() {
      ownedStorage();

      assert(
        !stopping &&
          server.pid &&
          server.exitCode === null &&
          server.signalCode === null,
      );

      assert.equal(process.env.NODE_ENV, "test");

      const bound = listeners();

      assert.equal(bound.length, 1);
      assert.equal(bound[0]?.[1], "127.0.0.1:" + port);
      assert.equal(bound[0]?.[4], String(server.pid));
    }

    try {
      console.log("Starting disposable replica");

      await waitUntil(async () => {
        assert(!childFailed);
        assert.equal(server.exitCode, null);

        return listeners().length > 0;
      });

      owned();

      const local = bootstrap.db("admin");

      console.log("Owner verified");

      const before = await local.command({ hello: 1 });

      assert(before.isreplicaset && !before.setName);

      owned();

      await local.command({
        replSetInitiate: {
          _id: replica,
          members: [{ _id: 0, host }],
        },
      });

      await waitUntil(async () => {
        const hello = await local.command({ hello: 1 });

        if (!hello.isWritablePrimary) return false;

        assert.equal(hello.setName, replica);
        assert.deepEqual(hello.hosts, [host]);

        return true;
      });

      owned();

      console.log("Primary ready");

      await local.command({
        createUser: setup.username,
        pwd: setup.password,
        roles: ["userAdminAnyDatabase"],
      });

      console.log("Bootstrap complete");

      owned();

      await admin.db("admin").command({
        grantRolesToUser: setup.username,
        roles: ["clusterMonitor", "hostManager"],
      });

      await bootstrap.close();

      console.log("Setup authorized");

      const status = await admin.db("admin").command({
        serverStatus: 1,
      });

      assert.equal(status.pid, server.pid);
      assert.equal(status.version, "8.0.40");

      owned();

      await admin.db(database).command({
        createUser: app.username,
        pwd: app.password,
        roles: ["readWrite"],
      });

      await mongoose.connect(endpoint, {
        ...options,
        auth: app,
        authSource: database,
        replicaSet: replica,
        autoIndex: false,
        autoCreate: false,
      });

      const db = mongoose.connection.db;

      assert(db && db.databaseName === database);

      assert.equal(
        (await db.command({ hello: 1 })).setName,
        replica,
      );

      console.log("Verified isolated primary", status.version);

      const operations = [
        installManifest,
        () => verifySeeds(owned, replica),
        ...(browser
          ? [
              async function fullStack() {
                const { verifyBrowser } = await import("./browser.js");

                await verifyBrowser(replica, owned, manual);
              },
            ]
          : [
              verifyConstraints,
              verifyTransactions,
              verifyModels,
              function authentication() {
                return verifyAuthentication(replica, owned);
              },
              function lifecycle() {
                return verifyLifecycle(replica, owned);
              },
              function authenticationSecurity() {
                return verifyBatchC(replica, owned);
              },
              verifyExpiration,
            ]),
      ];

      for (const operation of operations) {
        owned();
        resources();

        console.log(
          "Checking",
          operation.name || "seed plan",
        );

        try {
          await operation(db);
        } catch (error) {
          console.error(
            "FAILED OPERATION:",
            operation.name || "seed plan",
          );

          describeError(error);

          throw error;
        }
      }

      const final = await admin.db("admin").command({
        serverStatus: 1,
      });

      console.log(
        "Resident MiB",
        final.mem.resident,
        "Storage bytes",
        (await db.stats()).storageSize,
      );
    } catch (error) {
      console.error("DISPOSABLE TEST STAGE FAILED");
      describeError(error);

      throw error;
    } finally {
      try {
        await mongoose.disconnect();
        await bootstrap.close();

        if (server.exitCode === null && !server.killed) {
          owned();

          await admin
            .db("admin")
            .command({
              shutdown: 1,
              force: true,
              timeoutSecs: 1,
            })
            .catch(() => undefined);

          for (
            let attempt = 0;
            attempt < 80 && server.exitCode === null;
            attempt++
          ) {
            await sleep(200);
          }
        }
      } finally {
        if (server.exitCode === null && !server.killed) {
          server.kill();
        }

        await closed;
        await admin.close();

        process.off("SIGINT", interrupt);
        process.off("SIGTERM", interrupt);

        console.log("Shutdown code", server.exitCode);

        assert(!childFailed);
        assert.equal(server.exitCode, 0);
        assert.equal(listeners().length, 0);
      }
    }
  } finally {
    ownedStorage();

    assert(
      safeToRemove,
      "Child closure unconfirmed. Preserve run storage.",
    );

    rmSync(directory, {
      recursive: true,
      maxRetries: 4,
    });

    assert(!existsSync(directory));

    console.log("Owned directory removed");
  }
}

run()
  .then(() => {
    console.log("Disposable suite and shutdown passed");
  })
  .catch((error: unknown) => {
    describeError(error);

    const location =
      error instanceof Error
        ? error.stack
            ?.split("\n")
            .find(
              (line) =>
                line.includes("tests") &&
                line.includes("database") &&
                line.includes("at "),
            )
        : undefined;

    console.error(
      "Disposable verification failed",
      error instanceof Error ? error.name : "Error",
      location?.match(/[\w-]+\.ts:\d+:\d+/)?.[0],
    );

    process.exitCode = 1;
  });
