import { createHash, randomBytes } from "node:crypto";

export const limits = {
  idle: 30 * 60_000,
  absolute: 12 * 60 * 60_000,
  refresh: 60_000,
  sessions: 5,
  reset: 15 * 60_000,
} as const;

export function randomToken() {
  return randomBytes(32).toString("base64url");
}

export function validToken(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[A-Za-z0-9_-]{43}$/.test(value) &&
    Buffer.from(value, "base64url").toString("base64url") === value
  );
}

export function digest(token: string) {
  if (!validToken(token)) throw new Error("Invalid credential");
  return createHash("sha256").update(token).digest("hex");
}
