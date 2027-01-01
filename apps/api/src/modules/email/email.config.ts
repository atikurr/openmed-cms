
import { z } from "zod";

import { env } from "../../config/env.js";

const emailConfiguration = z.strictObject({
  apiKey: z
    .string()
    .min(10)
    .max(512)
    .regex(/^re_[A-Za-z0-9_-]+$/),

  fromAddress: z.email(),

  fromName: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[^<>\r\n]+$/),
});

export function productionEmailConfig() {
  if (
    env.NODE_ENV !== "production" ||
    process.env.NODE_ENV !== "production" ||
    process.env.OPENMED_DEV_AUTH_ENABLED === "true"
  ) {
    throw new Error(
      "Production email delivery unavailable",
    );
  }

  const parsed = emailConfiguration.safeParse({
    apiKey: process.env.RESEND_API_KEY,
    fromAddress: process.env.EMAIL_FROM_ADDRESS,
    fromName: process.env.EMAIL_FROM_NAME,
  });

  if (!parsed.success) {
    throw new Error(
      "Invalid production email configuration",
    );
  }

  return Object.freeze({
    provider: "resend" as const,

    endpoint: "https://api.resend.com/emails",

    apiKey: parsed.data.apiKey,

    fromAddress: parsed.data.fromAddress,

    fromName: parsed.data.fromName,

    from:
      `${parsed.data.fromName} ` +
      `<${parsed.data.fromAddress}>`,

    timeoutMs: 10_000,
  });
}
