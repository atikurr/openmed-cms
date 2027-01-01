import { randomUUID } from "node:crypto";

import express from "express";
import { Types } from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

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

import {
  CsrfToken,
  CSRF_MAX_TOKENS,
} from "../../src/modules/auth/csrf.model.js";

import { sessionCookie } from "../../src/modules/auth/session.cookie.js";

/* =========================================================
   ISOLATED AUTHENTICATION MOCKS
========================================================= */

vi.mock("../../src/modules/auth/authorization.js", () => ({
  principal: vi.fn(),
}));

vi.mock("../../src/modules/auth/session.repository.js", () => ({
  atomic: (work: () => Promise<unknown>) => work(),
}));

/* =========================================================
   TEST FIXTURES
========================================================= */

const origin = "https://example.test";

const cookie = sessionCookie("test", origin);

const token = randomToken();

const sessionPair = "__Host-openmed_session=" + token;

const trustedHeaders = {
  Origin: origin,
  "Sec-Fetch-Site": "same-origin",
};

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

/* =========================================================
   ISOLATED CSRF STORAGE CONTRACT
========================================================= */

const storageKeySchema = z.object({
  key: z.string().regex(/^(pre|session):[a-f0-9]{64}$/),
});

const tokenEntrySchema = z.object({
  tokenHash: z.string().regex(/^[a-f0-9]{64}$/),

  expiresAt: z.date(),
});

const storageReadSchema = storageKeySchema.extend({
  expiresAt: z.object({
    $gt: z.date(),
  }),
});

const storageUpdateSchema = z.tuple([
  z.object({
    $set: z.object({
      key: z.object({
        $literal: z.string(),
      }),

      tokens: z.object({
        $slice: z.tuple([
          z.object({
            $concatArrays: z.tuple([
              z.object({
                $filter: z.object({
                  input: z.object({
                    $ifNull: z.tuple([z.literal("$tokens"), z.tuple([])]),
                  }),

                  as: z.literal("entry"),

                  cond: z.object({
                    $gt: z.tuple([z.literal("$$entry.expiresAt"), z.date()]),
                  }),
                }),
              }),

              z.tuple([tokenEntrySchema]),
            ]),
          }),

          z.literal(-CSRF_MAX_TOKENS),
        ]),
      }),

      updatedAt: z.date(),
    }),
  }),

  z.object({
    $unset: z.literal("tokenHash"),
  }),
]);

type TokenEntry = z.output<typeof tokenEntrySchema>;

type StorageRecord = {
  _id: Types.ObjectId;

  key: string;

  tokens: TokenEntry[];

  expiresAt: Date;

  createdAt: Date;

  updatedAt: Date;
};

const storage = new Map<string, StorageRecord>();

/* =========================================================
   MOCK NATIVE DATABASE OPERATIONS

   Only this test file uses simulated CSRF storage.
   No real database connection is required.
========================================================= */

function mockCsrfStorage(): () => void {
  const update = vi
    .spyOn(CsrfToken.collection, "updateOne")
    .mockImplementation(async (filter, pipeline) => {
      const { key } = storageKeySchema.parse(filter);

      const [{ $set }] = storageUpdateSchema.parse(pipeline);

      if ($set.key.$literal !== key) {
        throw new Error("Invalid CSRF storage key.");
      }

      const [expression, limit] = $set.tokens.$slice;

      const [filterExpression, incoming] = expression.$concatArrays;

      const now = filterExpression.$filter.cond.$gt[1];

      const entry = incoming[0];

      const previous = storage.get(key);

      const active =
        previous?.tokens.filter(
          (candidate) => candidate.expiresAt.getTime() > now.getTime(),
        ) ?? [];

      const tokens = [...active, entry].slice(limit);

      const expiresAt = new Date(
        Math.max(
          previous?.expiresAt.getTime() ?? 0,

          entry.expiresAt.getTime(),
        ),
      );

      const id = previous?._id ?? new Types.ObjectId();

      storage.set(key, {
        _id: id,

        key,

        tokens,

        expiresAt,

        createdAt: previous?.createdAt ?? now,

        updatedAt: $set.updatedAt,
      });

      return {
        acknowledged: true,

        matchedCount: previous ? 1 : 0,

        modifiedCount: previous ? 1 : 0,

        upsertedCount: previous ? 0 : 1,

        upsertedId: previous ? null : id,
      };
    });

  const read = vi
    .spyOn(CsrfToken.collection, "findOne")
    .mockImplementation(async (filter) => {
      const query = storageReadSchema.parse(filter);

      const record = storage.get(query.key);

      if (
        !record ||
        record.expiresAt.getTime() <= query.expiresAt.$gt.getTime()
      ) {
        return null;
      }

      return {
        ...record,

        tokens: record.tokens.map((entry) => ({
          ...entry,
        })),
      };
    });

  const remove = vi
    .spyOn(CsrfToken.collection, "deleteOne")
    .mockImplementation(async (filter) => {
      const { key } = storageKeySchema.parse(filter);

      return {
        acknowledged: true,

        deletedCount: storage.delete(key) ? 1 : 0,
      };
    });

  return () => {
    update.mockRestore();

    read.mockRestore();

    remove.mockRestore();
  };
}

/* =========================================================
   TEST LIFECYCLE
========================================================= */

let restoreStorage: (() => void) | undefined;

beforeEach(() => {
  storage.clear();

  vi.mocked(principal).mockReset();

  restoreStorage = mockCsrfStorage();
});

afterEach(() => {
  restoreStorage?.();

  restoreStorage = undefined;

  storage.clear();

  vi.unstubAllEnvs();

  vi.useRealTimers();

  vi.clearAllMocks();
});

/* =========================================================
   ADMIN HTTP TEST APPLICATION
========================================================= */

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
      issued: {
        ...session,
        token,
      },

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

  return {
    client: request(server),

    sessions,

    mfa,
  };
}

/* =========================================================
   DIRECT CSRF HTTP TEST APPLICATION
========================================================= */

function csrfHarness() {
  const active = vi.fn(async () => true);

  const csrf = csrfProtection(origin, cookie, active);

  const server = express();

  server.use(requestIdMiddleware);

  server.get("/csrf", csrf.issue);

  server.post(
    "/protected/pre",

    csrf.protect("pre"),

    (_req, res) => {
      res.sendStatus(204);
    },
  );

  server.post(
    "/protected/session",

    csrf.protect("session"),

    (_req, res) => {
      res.sendStatus(204);
    },
  );

  server.use(errorMiddleware);

  return {
    client: request(server),

    active,
  };
}

/* =========================================================
   LOCAL ACTIVATION BOUNDARY
========================================================= */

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

  it("preserves valid pre-authentication state across router instances", async () => {
    const bootstrap = await harness()
      .client.get("/csrf")
      .set(trustedHeaders)
      .expect(200);

    const restarted = harness();

    const headers = {
      ...trustedHeaders,

      Cookie: String(bootstrap.headers["set-cookie"]).split(";")[0] ?? "",

      "X-CSRF-Token": bootstrap.body.data.csrfToken,
    };

    await restarted.client.post("/login").set(headers).send({}).expect(202);

    expect(restarted.mfa.begin).toHaveBeenCalledTimes(1);

    // Missing shared state must still fail closed.
    storage.clear();

    await restarted.client.post("/mfa/totp").set(headers).send({}).expect(403);

    expect(restarted.mfa.finish).not.toHaveBeenCalled();
  });
});

/* =========================================================
   TRUSTED ORIGIN AND FETCH METADATA
========================================================= */

describe("CSRF request origin", () => {
  it.each([
    "",
    "null",
    "https://example.test:443",
    "https://example.test.evil",
    "http://example.test",
  ])("denies untrusted origin %#", async (value) => {
    const { client } = harness();

    const result = await client
      .get("/csrf")
      .set("Origin", value)
      .set("Sec-Fetch-Site", "same-origin")
      .expect(403);

    expect(result.body.error.code).toBe("CSRF_VALIDATION_FAILED");

    expect(result.headers["set-cookie"]).toBeUndefined();

    expect(storage.size).toBe(0);
  });

  it("rejects requests without trusted Fetch Metadata", async () => {
    const { client } = csrfHarness();

    await client.get("/csrf").set("Origin", origin).expect(403);

    expect(storage.size).toBe(0);
  });

  it.each(["cross-site", "same-site", "none"])(
    "rejects unsupported Fetch Metadata %#",
    async (value) => {
      const { client } = csrfHarness();

      await client
        .get("/csrf")
        .set("Origin", origin)
        .set("Sec-Fetch-Site", value)
        .expect(403);

      expect(storage.size).toBe(0);
    },
  );

  it("accepts same-origin bootstrap without an Origin header", async () => {
    const { client } = csrfHarness();

    await client.get("/csrf").set("Sec-Fetch-Site", "same-origin").expect(200);

    expect(storage.size).toBe(1);
  });

  it("rejects wildcard configuration", () => {
    expect(() => csrfProtection("*", cookie, async () => true)).toThrow();
  });

  it("requires both trusted origin and Fetch Metadata for protected requests", async () => {
    const { client } = csrfHarness();

    const bootstrap = await client
      .get("/csrf")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .expect(200);

    const headers = {
      Cookie: sessionPair,

      "X-CSRF-Token": bootstrap.body.data.csrfToken,
    };

    await client
      .post("/protected/session")
      .set(headers)
      .set("Origin", origin)
      .expect(403);

    await client
      .post("/protected/session")
      .set(headers)
      .set("Sec-Fetch-Site", "same-origin")
      .expect(403);

    await client
      .post("/protected/session")
      .set(headers)
      .set(trustedHeaders)
      .expect(204);
  });
});

/* =========================================================
   DISTRIBUTED CSRF TOKEN STORAGE
========================================================= */

describe("Distributed CSRF token storage", () => {
  it("preserves multiple valid synchronizer tokens", async () => {
    const { client } = csrfHarness();

    const issue = () =>
      client
        .get("/csrf")
        .set(trustedHeaders)
        .set("Cookie", sessionPair)
        .expect(200);

    const first = await issue();

    const second = await issue();

    expect(first.body.data.csrfToken).not.toBe(second.body.data.csrfToken);

    for (const response of [first, second]) {
      await client
        .post("/protected/session")
        .set(trustedHeaders)
        .set("Cookie", sessionPair)
        .set("X-CSRF-Token", response.body.data.csrfToken)
        .expect(204);
    }

    expect(storage.size).toBe(1);

    expect([...storage.values()][0]?.tokens).toHaveLength(2);
  });

  it("limits active tokens and retires the oldest token", async () => {
    const { client } = csrfHarness();

    expect(CSRF_MAX_TOKENS).toBe(16);

    const issue = () =>
      client
        .get("/csrf")
        .set(trustedHeaders)
        .set("Cookie", sessionPair)
        .expect(200);

    const oldest = await issue();

    let newest = oldest;

    for (let index = 0; index < CSRF_MAX_TOKENS; index++) {
      newest = await issue();
    }

    expect([...storage.values()][0]?.tokens).toHaveLength(CSRF_MAX_TOKENS);

    await client
      .post("/protected/session")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .set("X-CSRF-Token", oldest.body.data.csrfToken)
      .expect(403);

    await client
      .post("/protected/session")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .set("X-CSRF-Token", newest.body.data.csrfToken)
      .expect(204);
  });

  it("does not store raw session or synchronizer tokens", async () => {
    const { client } = csrfHarness();

    const response = await client
      .get("/csrf")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .expect(200);

    const serialized = JSON.stringify([...storage.values()]);

    expect(serialized).not.toContain(token);

    expect(serialized).not.toContain(response.body.data.csrfToken);
  });

  it("rejects expired tokens even when a newer token exists", async () => {
    vi.useFakeTimers({
      toFake: ["Date"],
    });

    const { client } = csrfHarness();

    const first = await client
      .get("/csrf")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .expect(200);

    vi.setSystemTime(Date.now() + 300000);

    const second = await client
      .get("/csrf")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .expect(200);

    vi.setSystemTime(Date.now() + 301000);

    await client
      .post("/protected/session")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .set("X-CSRF-Token", first.body.data.csrfToken)
      .expect(403);

    await client
      .post("/protected/session")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .set("X-CSRF-Token", second.body.data.csrfToken)
      .expect(204);
  });
});

/* =========================================================
   AUTHENTICATION AND SYNCHRONIZER TOKENS
========================================================= */

describe("Synchronizer tokens", () => {
  it("binds login and MFA to the browser without accepting pre-session access", async () => {
    const { client, mfa } = harness();

    const bootstrap = await client.get("/csrf").set(trustedHeaders).expect(200);

    const headers = {
      ...trustedHeaders,

      Cookie: String(bootstrap.headers["set-cookie"]).split(";")[0] ?? "",

      "X-CSRF-Token": bootstrap.body.data.csrfToken,
    };

    await client.get("/me").set(headers).expect(401);

    await client.post("/login").set(trustedHeaders).send({}).expect(403);

    await client
      .post("/mfa/enroll")
      .set({
        ...headers,

        "X-CSRF-Token": randomToken(),
      })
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

    const first = await client
      .get("/csrf")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .expect(200);

    const headers = {
      ...trustedHeaders,

      Cookie: sessionPair,

      "X-CSRF-Token": first.body.data.csrfToken,
    };

    await client
      .post("/logout")
      .set({
        ...headers,

        Cookie: "__Host-openmed_session=" + randomToken(),
      })
      .send({})
      .expect(403);

    vi.mocked(principal).mockResolvedValueOnce(null);

    await client.post("/logout").set(headers).send({}).expect(403);

    vi.useFakeTimers({
      toFake: ["Date"],
    });

    vi.setSystemTime(Date.now() + 601000);

    await client.post("/logout").set(headers).send({}).expect(403);

    expect(sessions.revoke).not.toHaveBeenCalled();
  });

  it("permits only bound session changes and protects regeneration", async () => {
    const { client, sessions } = harness();

    const csrf = await client
      .get("/csrf")
      .set(trustedHeaders)
      .set("Cookie", sessionPair)
      .expect(200);

    const headers = {
      ...trustedHeaders,

      Cookie: sessionPair,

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
      .send({
        code: "123456",
      })
      .expect(200);

    await client.post("/logout-all").set(headers).send({}).expect(200);
  });
});

/* =========================================================
   OBJECT AUTHORIZATION
========================================================= */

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
      .send({
        assignedTo: actor.id,

        permissions: ["users.manage"],
      })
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

    server.use(errorMiddleware);

    await request(server).get("/resource").expect(204);
  });

  it("keeps incomplete security routes out of the real API", async () => {
    for (const path of ["csrf", "me", "sessions"]) {
      await request(app)
        .get("/api/v1/auth/" + path)
        .expect(404);
    }

    for (const path of ["enroll", "totp", "recovery", "regenerate", "remove"]) {
      await request(app)
        .post("/api/v1/auth/mfa/" + path)
        .send({})
        .expect(404);
    }
  });
});
