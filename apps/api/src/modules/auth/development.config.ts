import { z } from "zod";

import { env } from "../../config/env.js";
import {
  configureDevelopmentGuard,
  developmentGuard,
} from "./development.guard.js";

const configuration = z.strictObject({
  enabled: z.literal("true"),
  key: z.string().regex(/^[a-fA-F0-9]{64}$/),
  version: z.string().regex(/^[1-9][0-9]{0,8}$/),
});

export function developmentAuthConfig() {
  const parsed = configuration.safeParse({
    enabled: process.env.OPENMED_DEV_AUTH_ENABLED,
    key: process.env.OPENMED_DEV_MFA_KEY,
    version: process.env.OPENMED_DEV_MFA_KEY_VERSION,
  });

  if (!parsed.success) {
    throw new Error("Invalid development authentication configuration");
  }

  const key = Buffer.from(parsed.data.key, "hex");
  const version = Number(parsed.data.version);

  if (
    key.length !== 32 ||
    !key.some(Boolean) ||
    !Number.isSafeInteger(version) ||
    version < 1
  ) {
    throw new Error("Invalid development MFA configuration");
  }

  configureDevelopmentGuard(env);

  const guard = developmentGuard();

  return {
    mode: "development" as const,
    origin: "http://localhost:3000" as const,
    key,
    version,
    guard,
  };
}