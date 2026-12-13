import { randomBytes } from "node:crypto";

import { z } from "zod";

import { recordAttempt } from "./auth.audit.js";
import { lookupCredential } from "./auth.repository.js";
import { email } from "./auth.validation.js";
import {
  hashPassword,
  passwordInput,
  supportedHash,
  verifyPassword,
} from "./password.js";

export const loginInput = z.strictObject({ email, password: passwordInput });

let dummy: Promise<string> | undefined;

export function dummyHash() {
  dummy ??= hashPassword(randomBytes(32).toString("hex")).catch(() => {
    dummy = undefined;
    throw new Error("Credential check unavailable");
  });
  return dummy;
}

/** Internal password decision only. Never use this result as a session. */
export async function checkCredentials(input: unknown, requestId: string) {
  const parsed = loginInput.safeParse(input);
  if (!parsed.success || !z.uuidv4().safeParse(requestId).success)
    return "invalid" as const;
  try {
    const fallback = await dummyHash();
    const account = await lookupCredential(parsed.data.email);
    const usable = account && supportedHash(account.hash);
    const matches = await verifyPassword(
      usable ? account.hash : fallback,
      parsed.data.password,
    );
    const verified = Boolean(usable && account.active && matches);
    await recordAttempt(requestId, account?.id, verified);
    return verified ? ("password-verified" as const) : ("denied" as const);
  } catch {
    return "unavailable" as const;
  }
}
