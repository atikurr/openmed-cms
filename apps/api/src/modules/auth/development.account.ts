import { z } from "zod";

import { developmentGuard } from "./development.guard.js";

const accountEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .email()
  .refine((email) => !email.endsWith("@example.test"));

export function developmentAccountFilter() {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.OPENMED_DEV_AUTH_ENABLED !== "true"
  ) {
    throw new Error("Development authentication unavailable");
  }

  developmentGuard()();

  const parsed = accountEmail.safeParse(process.env.OPENMED_DEV_ADMIN_EMAIL);

  if (!parsed.success) {
    throw new Error("Invalid development account configuration");
  }

  return {
    email: parsed.data,
    status: "active" as const,
    passwordChangedAt: { $type: "date" as const },
    credentialVersion: { $gte: 1 },
    "roleIds.0": { $exists: true },
  };
}
