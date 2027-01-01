import { timingSafeEqual } from "node:crypto";

import { AppError } from "../../errors/app.error.js";

import { digest, randomToken, validToken } from "./auth.tokens.js";

import { CsrfToken, CSRF_MAX_TOKENS } from "./csrf.model.js";

import type { Request, RequestHandler, Response } from "express";

import type { SessionCookie } from "./session.cookie.js";

const lifetime = 10 * 60_000;

type CsrfScope = "pre" | "session";

function preSession(preName: string, header: string | undefined) {
  const values = header
    ?.split(";")
    .map((pair) => pair.trim())
    .filter((pair) => pair.startsWith(preName + "="));

  const value = values?.[0]?.slice(preName.length + 1);

  return values?.length === 1 && validToken(value) ? value : null;
}

function reject() {
  return new AppError("Request denied.", {
    statusCode: 403,
    code: "CSRF_VALIDATION_FAILED",
  });
}

function storageUnavailable() {
  return new AppError("Service temporarily unavailable.", {
    statusCode: 503,
    code: "CSRF_STORAGE_UNAVAILABLE",
    isOperational: true,
  });
}

function key(scope: CsrfScope, value: string) {
  return scope + ":" + digest(value);
}

function trustedBootstrap(
  req: Request,
  origin: string,
  local: boolean,
): boolean {
  const suppliedOrigin = req.get("origin");

  const fetchSite = req.get("sec-fetch-site");

  if (local) {
    return suppliedOrigin === origin;
  }

  if (suppliedOrigin !== undefined && suppliedOrigin !== origin) {
    return false;
  }

  return fetchSite === "same-origin";
}

async function removeToken(scope: CsrfScope, value: string): Promise<boolean> {
  try {
    const result = await CsrfToken.deleteOne({
      key: key(scope, value),
    });

    return result.deletedCount === 1;
  } catch {
    throw storageUnavailable();
  }
}

function duplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

async function storeToken(
  scope: CsrfScope,
  browser: string,
  token: string,
): Promise<void> {
  const storageKey = key(scope, browser);

  const tokenHash = digest(token);

  for (let attempt = 0; attempt < 3; attempt++) {
    const now = new Date();

    const expiresAt = new Date(now.getTime() + lifetime);

    try {
      await CsrfToken.collection.updateOne(
        {
          key: storageKey,
        },
        [
          {
            $set: {
              key: {
                $literal: storageKey,
              },

              tokens: {
                $slice: [
                  {
                    $concatArrays: [
                      {
                        $filter: {
                          input: {
                            $ifNull: ["$tokens", []],
                          },

                          as: "entry",

                          cond: {
                            $gt: ["$$entry.expiresAt", now],
                          },
                        },
                      },

                      [
                        {
                          tokenHash,
                          expiresAt,
                        },
                      ],
                    ],
                  },

                  -CSRF_MAX_TOKENS,
                ],
              },

              expiresAt: {
                $max: [
                  {
                    $ifNull: ["$expiresAt", expiresAt],
                  },

                  expiresAt,
                ],
              },

              createdAt: {
                $ifNull: ["$createdAt", now],
              },

              updatedAt: now,
            },
          },

          {
            $unset: "tokenHash",
          },
        ],
        {
          upsert: true,
        },
      );

      return;
    } catch (error) {
      if (duplicateKey(error) && attempt < 2) {
        continue;
      }

      throw storageUnavailable();
    }
  }

  throw storageUnavailable();
}

async function readTokens(scope: CsrfScope, browser: string) {
  try {
    return await CsrfToken.findOne({
      key: key(scope, browser),

      expiresAt: {
        $gt: new Date(),
      },
    })
      .select("+tokens expiresAt")
      .lean()
      .maxTimeMS(2000);
  } catch {
    throw storageUnavailable();
  }
}

export function csrfProtection(
  origin: string,
  cookie: SessionCookie,
  active: (token: string) => Promise<boolean>,
): {
  browser: (header: string | undefined) => string | null;

  clear: (res: Response) => void;

  issue: RequestHandler;

  protect: (scope: CsrfScope) => RequestHandler;

  retire: (browser: string) => Promise<boolean>;
} {
  const trusted = new URL(origin);

  const local = cookie.local && origin === "http://localhost:3000";

  if (
    trusted.origin !== origin ||
    (cookie.local ? !local : trusted.protocol !== "https:")
  ) {
    throw new Error("Invalid origin");
  }

  const preName = local ? "openmed_dev_pre" : "__Host-openmed_pre";

  const preOptions = {
    secure: !local,

    httpOnly: true,

    sameSite: "lax",

    path: "/",
  } as const;

  const issue: RequestHandler = async (req, res) => {
    res.setHeader("Cache-Control", "no-store");

    if (!trustedBootstrap(req, origin, local)) {
      throw reject();
    }

    const header = req.headers.cookie;

    const token = cookie.read(header);

    if (token && !(await active(token))) {
      cookie.clear(res);

      await removeToken("session", token);

      throw reject();
    }

    const previous = preSession(preName, header);

    const browser = token ?? previous ?? randomToken();

    const csrfToken = randomToken();

    await storeToken(token ? "session" : "pre", browser, csrfToken);

    if (!token) {
      res.cookie(preName, browser, {
        ...preOptions,

        maxAge: lifetime,
      });
    }

    res.json({
      success: true,

      data: {
        csrfToken,
      },
    });
  };

  function protect(scope: CsrfScope): RequestHandler {
    return async (req, res, next) => {
      res.setHeader("Cache-Control", "no-store");

      const header = req.headers.cookie;

      const supplied = req.get("X-CSRF-Token");

      const browser =
        scope === "pre" ? preSession(preName, header) : cookie.read(header);

      if (req.get("origin") !== origin || !validToken(supplied) || !browser) {
        throw reject();
      }

      if (!local && req.get("sec-fetch-site") !== "same-origin") {
        throw reject();
      }

      if (scope === "pre" && cookie.read(header)) {
        throw reject();
      }

      const entry = await readTokens(scope, browser);

      if (
        !entry ||
        !Array.isArray(entry.tokens) ||
        entry.tokens.length === 0 ||
        entry.tokens.length > CSRF_MAX_TOKENS
      ) {
        throw reject();
      }

      const suppliedHash = Buffer.from(digest(supplied), "hex");

      const now = Date.now();

      let matched = false;

      for (const candidate of entry.tokens) {
        if (
          !(candidate.expiresAt instanceof Date) ||
          candidate.expiresAt.getTime() <= now ||
          typeof candidate.tokenHash !== "string" ||
          !/^[a-f0-9]{64}$/.test(candidate.tokenHash)
        ) {
          continue;
        }

        const expectedHash = Buffer.from(candidate.tokenHash, "hex");

        if (
          expectedHash.length === suppliedHash.length &&
          timingSafeEqual(expectedHash, suppliedHash)
        ) {
          matched = true;
        }
      }

      if (!matched) {
        throw reject();
      }

      if (scope === "session" && !(await active(browser))) {
        throw reject();
      }

      next();
    };
  }

  async function retire(browser: string): Promise<boolean> {
    if (!validToken(browser)) {
      return false;
    }

    return removeToken("pre", browser);
  }

  return {
    issue,

    protect,

    retire,

    browser: (header) => preSession(preName, header),

    clear: (res) => {
      res.clearCookie(preName, preOptions);
    },
  };
}
