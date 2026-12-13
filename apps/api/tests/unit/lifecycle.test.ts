import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  digest,
  limits,
  randomToken,
  validToken,
} from "../../src/modules/auth/auth.tokens.js";
import {
  disposableResets,
  forgotInput,
  resetInput,
} from "../../src/modules/auth/reset.service.js";
import { sessionCookie } from "../../src/modules/auth/session.cookie.js";
import { disposableSessions } from "../../src/modules/auth/session.service.js";

describe("Opaque tokens", () => {
  it("generates independent 32-byte values and deterministic SHA-256 lookups", () => {
    const first = randomToken();
    const second = randomToken();
    expect(validToken(first)).toBe(true);
    expect(Buffer.from(first, "base64url")).toHaveLength(32);
    expect(first).not.toBe(second);
    expect(digest(first)).toMatch(/^[a-f0-9]{64}$/);
    expect(digest(first)).not.toBe(digest(second));
    expect(digest(first)).toBe(digest(first));
  });

  it.each([
    "",
    "a".repeat(42),
    "Z".repeat(43),
    "x".repeat(44),
    randomToken() + "=",
  ])("rejects malformed input %#", (input) => {
    expect(() => digest(input)).toThrow("Invalid credential");
  });

  it("preserves the reviewed time and capacity limits", () => {
    expect(limits).toEqual({
      idle: 1800000,
      absolute: 43200000,
      refresh: 60000,
      sessions: 5,
      reset: 900000,
    });
  });
});

describe("Closed lifecycle boundaries", () => {
  it("denies session and reset factories outside the owned runner", () => {
    const replica = "isolated-" + randomUUID();
    expect(() => disposableSessions(replica, () => {})).toThrow(/target/);
    expect(() =>
      disposableResets(
        replica,
        () => {},
        { send: async () => {} },
        "https://example.test",
      ),
    ).toThrow(/target/);
  });

  it("accepts only normalized account identifiers for requests", () => {
    expect(forgotInput.parse({ email: " Test@Example.test " })).toEqual({
      email: "test@example.test",
    });
    expect(
      forgotInput.safeParse({ email: "test@example.test", role: "admin" })
        .success,
    ).toBe(false);
  });

  it("rejects privilege fields and invalid replacement passwords", () => {
    const input = { token: randomToken(), password: randomUUID() };
    expect(resetInput.safeParse(input).success).toBe(true);
    expect(resetInput.safeParse({ ...input, password: "short" }).success).toBe(
      false,
    );
    expect(
      resetInput.safeParse({ ...input, credentialVersion: 2 }).success,
    ).toBe(false);
  });

  it.each([
    "http://localhost",
    "http://example.test",
    "https://example.test/path",
    "",
  ])("refuses unsafe production origins %#", (origin) => {
    expect(() => sessionCookie("production", origin)).toThrow();
  });

  it("refuses ambiguous cookie values and separate development names", () => {
    const cookie = sessionCookie("production", "https://example.test");
    const token = randomToken();
    const pair = "__Host-openmed_session=" + token;
    expect(cookie.read(pair)).toBe(token);
    expect(cookie.read(pair + "; " + pair)).toBeNull();
    expect(cookie.read("openmed_dev_session=" + token)).toBeNull();
    expect(cookie.read(undefined)).toBeNull();
  });
});
