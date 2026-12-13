import { limits, validToken } from "./auth.tokens.js";

import type { CookieOptions, Response } from "express";

export function sessionCookie(
  environment: "development" | "production" | "test",
  frontend: string,
) {
  const origin = new URL(frontend);
  if (
    origin.origin !== frontend ||
    !["development", "production", "test"].includes(environment)
  ) {
    throw new Error("Invalid cookie configuration");
  }
  const local =
    environment === "development" &&
    origin.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (!local && origin.protocol !== "https:") throw new Error("HTTPS required");
  const name = local ? "openmed_dev_session" : "__Host-openmed_session";
  const options: CookieOptions = {
    httpOnly: true,
    secure: !local,
    path: "/",
    sameSite: "lax",
  };

  function read(header: string | undefined) {
    const prefix = name + "=";
    const matches = header
      ?.split(";")
      .map((pair) => pair.trim())
      .filter((pair) => pair.startsWith(prefix));
    const token = matches?.[0]?.slice(prefix.length);
    return matches?.length === 1 && validToken(token) ? token : null;
  }

  function write(
    res: Response,
    token: string,
    session: { idleExpiresAt: Date; absoluteExpiresAt: Date },
  ) {
    const now = Date.now();
    const deadline = Math.min(
      session.idleExpiresAt.getTime(),
      session.absoluteExpiresAt.getTime(),
      now + limits.idle,
    );
    if (!validToken(token) || !Number.isFinite(deadline) || deadline <= now)
      throw new Error("Invalid session");
    res.cookie(name, token, { ...options, expires: new Date(deadline) });
  }

  function clear(res: Response) {
    res.clearCookie(name, options);
  }

  return { read, write, clear, local };
}

export type SessionCookie = ReturnType<typeof sessionCookie>;
