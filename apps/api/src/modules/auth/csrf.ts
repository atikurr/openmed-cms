import { timingSafeEqual } from "node:crypto";

import { AppError } from "../../errors/app.error.js";

import { digest, randomToken, validToken } from "./auth.tokens.js";

import type { RequestHandler } from "express";
import type { SessionCookie } from "./session.cookie.js";

const lifetime = 10 * 60_000;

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

// Bounded per-router synchronizer store. Loss of state requires a fresh token.
export function csrfProtection(
  origin: string,
  cookie: SessionCookie,
  active: (token: string) => Promise<boolean>,
): {
  browser: (header: string | undefined) => string | null;
  clear: (res: import("express").Response) => void;
  issue: RequestHandler;
  protect: (scope: "pre" | "session") => RequestHandler;
  retire: (browser: string) => boolean;
} {
  const trusted = new URL(origin);
  const local = cookie.local && origin === "http://localhost:3000";
  if (
    trusted.origin !== origin ||
    (cookie.local ? !local : trusted.protocol !== "https:")
  )
    throw new Error("Invalid origin");
  const preName = local ? "openmed_dev_pre" : "__Host-openmed_pre";
  const preOptions = {
    secure: !local,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  } as const;
  const entries = new Map<string, { hash: Buffer; expires: number }>();
  const key = (scope: string, value: string) => scope + ":" + digest(value);
  const issue: RequestHandler = async (req, res) => {
    if (req.get("origin") !== origin) throw reject();
    const header = req.headers.cookie;
    const token = cookie.read(header);
    if (token && !(await active(token))) {
      // Expired HttpOnly cookies cannot be removed by the frontend.
      cookie.clear(res);
      throw reject();
    }
    for (const [id, value] of entries)
      if (value.expires <= Date.now()) entries.delete(id);
    if (entries.size >= 4096) throw reject();
    const browser = token ?? randomToken();
    if (!token) {
      const previous = preSession(preName, header);
      if (previous) entries.delete(key("pre", previous));
      res.cookie(preName, browser, { ...preOptions, maxAge: lifetime });
    }
    const csrfToken = randomToken();
    entries.set(key(token ? "session" : "pre", browser), {
      hash: Buffer.from(digest(csrfToken), "hex"),
      expires: Date.now() + lifetime,
    });
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: { csrfToken } });
  };

  function protect(scope: "pre" | "session"): RequestHandler {
    return async (req, res, next) => {
      const header = req.headers.cookie;
      const supplied = req.get("X-CSRF-Token");
      const browser =
        scope === "pre" ? preSession(preName, header) : cookie.read(header);
      if (req.get("origin") !== origin || !validToken(supplied) || !browser)
        throw reject();
      const entry = entries.get(key(scope, browser));
      if (
        !entry ||
        entry.expires <= Date.now() ||
        !timingSafeEqual(entry.hash, Buffer.from(digest(supplied), "hex"))
      )
        throw reject();
      if (scope === "session" && !(await active(browser))) throw reject();
      if (scope === "pre" && cookie.read(header)) throw reject();
      next();
    };
  }
  const retire = (browser: string) => entries.delete(key("pre", browser));
  return {
    issue,
    protect,
    retire,
    browser: (header) => preSession(preName, header),
    clear: (res) => res.clearCookie(preName, preOptions),
  };
}
