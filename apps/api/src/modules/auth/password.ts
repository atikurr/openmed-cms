import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";

import { argon2id } from "./auth.validation.js";

export const passwordInput = z
  .string()
  .max(256)
  .refine(
    (value) =>
      value.length <= 256 &&
      !/\p{Cs}/u.test(value) &&
      Array.from(value).length >= 15 &&
      Array.from(value).length <= 128 &&
      Buffer.byteLength(value) <= 512,
  );

const policy = {
  // Native binding enum values for Argon2id and v19. NodeNext cannot import ambient const enums.
  algorithm: 2,
  version: 1,
  memoryCost: 32768,
  timeCost: 3,
  parallelism: 1,
  outputLen: 32,
} as const;

// Never allow a stored PHC string to select arbitrary native resource costs.
const current = "m=32768,t=3,p=1";
const supported = new Set([current, "m=19456,t=2,p=1", "m=65536,t=3,p=1"]);

export function supportedHash(encoded: string) {
  if (!argon2id.safeParse(encoded).success) return false;
  const [, , , parameters, salt, digest] = encoded.split("$");
  return (
    supported.has(parameters ?? "") &&
    salt?.length === 22 &&
    digest?.length === 43
  );
}

export function needsRehash(encoded: string) {
  return !supportedHash(encoded) || encoded.split("$")[3] === "m=19456,t=2,p=1";
}

let inFlight = 0;

async function bounded<T>(operation: () => Promise<T>) {
  if (inFlight >= 2) throw new Error("Password capacity exceeded");
  inFlight++;
  try {
    return await operation();
  } catch {
    throw new Error("Password operation unavailable");
  } finally {
    inFlight--;
  }
}

export async function hashPassword(value: string) {
  if (!passwordInput.safeParse(value).success)
    throw new Error("Invalid passphrase");
  const encoded = await bounded(() => hash(value, policy));
  if (!supportedHash(encoded) || needsRehash(encoded))
    throw new Error("Unexpected hash format");
  return encoded;
}

export async function verifyPassword(encoded: string, value: string) {
  if (!supportedHash(encoded) || !passwordInput.safeParse(value).success)
    return false;
  return bounded(() => verify(encoded, value).catch(() => false));
}
