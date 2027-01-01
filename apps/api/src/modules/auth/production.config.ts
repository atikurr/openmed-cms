
import { z } from "zod";

import { env } from "../../config/env.js";

const configuration = z.strictObject({
  key: z.string().regex(/^[a-fA-F0-9]{64}$/),
  version: z.string().regex(/^[1-9][0-9]{0,8}$/),
});

export function productionAuthConfig() {
  function guard(): void {
    if (
      env.NODE_ENV !== "production" ||
      process.env.NODE_ENV !== "production" ||
      process.env.OPENMED_DEV_AUTH_ENABLED === "true"
    ) {
      throw new Error(
        "Production authentication unavailable",
      );
    }

    const origin = new URL(env.CLIENT_URL);

    if (
      origin.protocol !== "https:" ||
      origin.origin !== env.CLIENT_URL
    ) {
      throw new Error("Invalid production origin");
    }
  }

  guard();

  const parsed = configuration.safeParse({
    key: process.env.OPENMED_MFA_KEY,
    version: process.env.OPENMED_MFA_KEY_VERSION,
  });

  if (!parsed.success) {
    throw new Error(
      "Invalid production authentication configuration",
    );
  }

  const key = Buffer.from(parsed.data.key, "hex");
  const version = Number(parsed.data.version);

  if (
    key.length !== 32 ||
    !key.some(Boolean) ||
    !Number.isSafeInteger(version) ||
    version < 1
  ) {
    throw new Error("Invalid production MFA configuration");
  }

  return {
    mode: "production" as const,
    origin: env.CLIENT_URL,
    key,
    version,
    guard,
  };
}
