import { randomBytes } from "node:crypto";

/**
 * Generate isolated authentication configuration for regression
 * child processes without using real production credentials.
 */
export function authenticationFixture(mode: string): NodeJS.ProcessEnv {
  return {
    OPENMED_DEV_AUTH_ENABLED: "false",

    OPENMED_MFA_KEY:
      mode === "production" ? randomBytes(32).toString("hex") : undefined,

    OPENMED_MFA_KEY_VERSION: mode === "production" ? "1" : undefined,
  };
}
