import { randomBytes } from "node:crypto";

import { hash } from "@node-rs/argon2";
import { pino } from "pino";
import { describe, expect, it } from "vitest";

import { loggerOptions } from "../../src/config/logger.js";
import { loginInput } from "../../src/modules/auth/auth.service.js";
import {
  hashPassword,
  needsRehash,
  passwordInput,
  verifyPassword,
} from "../../src/modules/auth/password.js";

const password = " বাংলা বাক্য " + randomBytes(12).toString("hex") + " ";
const input = { email: " Sample@Example.test ", password };

describe("Administrator passwords", () => {
  it("uses a fresh Argon2id salt and preserves Unicode and whitespace", async () => {
    const first = await hashPassword(password);
    const second = await hashPassword(password);
    expect(first).toMatch(/^\$argon2id\$v=19\$m=32768,t=3,p=1\$/);
    expect(second).not.toBe(first);
    expect(needsRehash(first)).toBe(false);
    expect(await verifyPassword(first, password)).toBe(true);
    expect(await verifyPassword(first, password.trim())).toBe(false);
    expect(await verifyPassword(first, password + "x")).toBe(false);
  });

  it("detects the previous work factor without downgrading stronger hashes", async () => {
    const previous = await hash(password, {
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    expect(needsRehash(previous)).toBe(true);
    expect(await verifyPassword(previous, password)).toBe(true);
    expect(needsRehash(previous.replace("19456,t=2", "65536,t=3"))).toBe(false);
  });

  it("rejects invalid records and unbounded work factors", async () => {
    const valid = await hashPassword(password);
    for (const encoded of [
      "bad",
      valid.replace("32768", "999999999"),
      valid.replace("argon2id", "argon2i"),
    ]) {
      expect(await verifyPassword(encoded, password)).toBe(false);
    }
  });

  it("enforces character limits without truncating or replacing surrogates", async () => {
    expect(passwordInput.safeParse("😀".repeat(128)).success).toBe(true);
    for (const invalid of [
      "x".repeat(14),
      "x".repeat(129),
      password + "\ud800",
    ]) {
      await expect(hashPassword(invalid)).rejects.toThrow("Invalid passphrase");
    }
  });

  it("excludes both password and encoded value from structured events", async () => {
    const passwordHash = await hashPassword(password);
    let output = "";
    const logger = pino(
      { ...loggerOptions, level: "info" },
      {
        write(chunk) {
          output += chunk;
        },
      },
    );
    logger.info({
      password,
      passwordHash,
      method: "POST",
      err: new Error(password),
    });
    expect(output).toContain("POST");
    expect(output).not.toContain(password);
    expect(output).not.toContain(passwordHash);
  });
});

describe("Login contract", () => {
  it("normalizes only email", () => {
    expect(loginInput.parse(input)).toEqual({
      email: "sample@example.test",
      password,
    });
  });
  it.each(["role", "permissionIds", "status", "activate", "other"])(
    "rejects unexpected %s",
    (key) => {
      expect(loginInput.safeParse({ ...input, [key]: true }).success).toBe(
        false,
      );
    },
  );
});
