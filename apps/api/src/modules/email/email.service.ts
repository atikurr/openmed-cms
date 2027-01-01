
import { z } from "zod";

import {
  productionEmailConfig,
} from "./email.config.js";

const emailInput = z.strictObject({
  to: z.email(),

  subject: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\r\n]+$/),

  html: z
    .string()
    .min(1)
    .max(200_000),

  text: z
    .string()
    .min(1)
    .max(50_000),

  idempotencyKey: z
    .string()
    .min(1)
    .max(256)
    .regex(/^[A-Za-z0-9._:/-]+$/),
});

const deliveryResponse = z.object({
  id: z.string().min(1).max(200),
});

export type EmailMessage = z.input<
  typeof emailInput
>;

export type EmailDeliveryResult = Readonly<{
  id: string;
}>;

export interface EmailDelivery {
  send(
    message: EmailMessage,
  ): Promise<EmailDeliveryResult>;
}

export function productionEmailDelivery(): EmailDelivery {
  const config = productionEmailConfig();

  async function send(
    message: EmailMessage,
  ): Promise<EmailDeliveryResult> {
    const parsed = emailInput.safeParse(message);

    if (!parsed.success) {
      throw new Error(
        "Invalid email delivery request",
      );
    }

    const input = parsed.data;

    if (
      input.to.toLowerCase().endsWith("@example.test")
    ) {
      throw new Error(
        "Invalid production email recipient",
      );
    }

    try {
      const response = await fetch(
        config.endpoint,
        {
          method: "POST",

          headers: {
            Authorization: `Bearer ${config.apiKey}`,

            "Content-Type": "application/json",

            Accept: "application/json",

            "Idempotency-Key": input.idempotencyKey,
          },

          body: JSON.stringify({
            from: config.from,

            to: [input.to],

            subject: input.subject,

            html: input.html,

            text: input.text,
          }),

          signal: AbortSignal.timeout(
            config.timeoutMs,
          ),

          redirect: "error",
        },
      );

      if (!response.ok) {
        await response.body?.cancel();

        throw new Error(
          "Email provider rejected delivery",
        );
      }

      const result = deliveryResponse.safeParse(
        await response.json(),
      );

      if (!result.success) {
        throw new Error(
          "Invalid email provider response",
        );
      }

      return Object.freeze({
        id: result.data.id,
      });
    } catch {
      // Never expose provider responses, credentials,
      // recipient addresses, or email content.

      throw new Error(
        "Email delivery unavailable",
      );
    }
  }

  return Object.freeze({
    send,
  });
}
