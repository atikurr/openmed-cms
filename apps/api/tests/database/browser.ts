import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { resolve } from "node:path";
import {
  mkdtempSync,
  cpSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  existsSync,
} from "node:fs";

import { Session } from "../../src/modules/auth/credential.model.js";
import { User } from "../../src/modules/auth/identity.model.js";
import {
  applyFixturePlan,
  provisionFixture,
} from "../../src/modules/auth/operator.js";

function webProcess(directory: string) {
  const {
    SystemRoot,
    USERPROFILE,
    TEMP,
    TMP,
    LOCALAPPDATA,
    APPDATA,
    Path,
    ComSpec,
  } = process.env;
  return fork(resolve("../web/tests/full-stack.mjs"), [], {
    cwd: directory,
    execArgv: [],
    stdio: ["ignore", "ignore", "ignore", "ipc"],
    env: {
      SystemRoot,
      USERPROFILE,
      TEMP,
      TMP,
      LOCALAPPDATA,
      APPDATA,
      Path,
      ComSpec,
      NODE_ENV: "development",
      NEXT_TELEMETRY_DISABLED: "1",
      OPENMED_DISPOSABLE_UI: "1",
    },
  });
}

async function removeWebCopy(directory: string, modules: string) {
  assert.equal(realpathSync(directory), directory);
  if (existsSync(modules)) unlinkSync(modules);
  for (let attempt = 0; ; attempt++) {
    try {
      rmSync(directory, { recursive: true, maxRetries: 5 });
      break;
    } catch (error) {
      if (attempt === 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  assert(!existsSync(directory));
}

export async function verifyBrowser(replica: string, owned: () => void) {
  owned();
  await import("../environment.js");
  process.env.CLIENT_URL = "http://localhost:3000";
  const { createDisposableApplication } = await import("../../src/app.js");
  const app = await createDisposableApplication(
    {
      mode: "disposable",
      origin: process.env.CLIENT_URL,
      key: randomBytes(32),
      version: 1,
    },
    replica,
    owned,
  );
  await applyFixturePlan(replica, owned);
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  assert.equal(
    await provisionFixture(
      replica,
      owned,
      {
        email,
        displayName: "Synthetic operator",
        activate: true,
        requestId: randomUUID(),
        authorization: "disposable-only",
      },
      async () => password,
    ),
    "created",
  );
  const operator = await User.findOne({ email }).orFail();
  const server = createServer(app);
  const directory = mkdtempSync(resolve("../../.turbo/web-auth-"));
  const modules = resolve(directory, "node_modules");
  try {
    assert.equal(realpathSync(directory), directory);
    for (const entry of [
      "src",
      "next.config.ts",
      "tsconfig.json",
      "package.json",
    ]) {
      cpSync(resolve("../web", entry), resolve(directory, entry), {
        recursive: true,
      });
    }
    symlinkSync(resolve("../web/node_modules"), modules, "junction");
    server.listen(5000, "127.0.0.1");
    await once(server, "listening");
    const child = webProcess(directory);
    const closed = once(child, "close");
    const timeout = setTimeout(() => child.kill(), 180000);
    let passed = false;
    child.on("message", async (message: unknown) => {
      if (typeof message === "string" && /^[a-z0-9 -]{1,80}$/i.test(message)) {
        console.log("Browser checkpoint", message);
        if (message === "complete") passed = true;
        if (message === "expire") {
          try {
            owned();
            const record = await Session.findOne({
              userId: operator._id,
              revokedAt: null,
            }).orFail();
            const updated = await Session.collection.updateOne(
              { _id: record._id, userId: operator._id },
              { $set: { idleExpiresAt: new Date(Date.now() - 1000) } },
            );
            assert.equal(updated.modifiedCount, 1);
            child.send("expired");
          } catch {
            child.kill();
          }
        }
      }
    });
    try {
      child.send({ email, password });
      const [code] = await closed;
      assert.equal(code, 0);
      assert(passed);
    } finally {
      clearTimeout(timeout);
      if (child.exitCode === null && !child.killed) {
        child.kill();
        await closed;
      }
    }
  } finally {
    if (server.listening) {
      const stopped = once(server, "close");
      server.close();
      server.closeAllConnections();
      await stopped;
    }
    await removeWebCopy(directory, modules);
    console.log("Owned web runner stopped and storage removed");
  }
}
