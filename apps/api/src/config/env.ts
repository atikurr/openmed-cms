
import "dotenv/config";
import { pino } from "pino";
import { LOG_LEVELS } from "../constants/logger.constants.js";
import { z } from "zod";

// ==========================================
// HTTP ORIGIN VALIDATION
// ==========================================

const isValidHttpOrigin = (value: string): boolean => {
  try {
    const url = new URL(value);

    return (
      (url.protocol === "http:" ||
        url.protocol === "https:") &&
      value === url.origin
    );
  } catch {
    return false;
  }
};

// ==========================================
// ENVIRONMENT SCHEMA
// ==========================================

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    LOG_LEVEL: z.enum(LOG_LEVELS).optional(),
    API_DOCS_ENABLED: z.enum(["true", "false"]).optional(),

    PORT: z.coerce
      .number()
      .int()
      .min(1)
      .max(65535)
      .default(5000),

    CLIENT_URL: z
      .string()
      .trim()
      .default("http://localhost:3000")
      .refine(isValidHttpOrigin, {
        message: "CLIENT_URL must be a valid HTTP or HTTPS origin",
      }),

    MONGODB_URI: z
      .string()
      .min(1)
      .refine(
        (value) =>
          value.startsWith("mongodb+srv://") ||
          value.startsWith("mongodb://"),
        {
          message: "Invalid MongoDB connection URI",
        },
      ),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === "production" &&
      !data.CLIENT_URL.startsWith("https://")
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["CLIENT_URL"],
        message: "Production CLIENT_URL must use HTTPS",
      });
    }
  })
  .transform((data) => ({
    ...data,
    API_DOCS_ENABLED: data.API_DOCS_ENABLED === undefined
      ? data.NODE_ENV === "development"
      : data.API_DOCS_ENABLED === "true",
  }));

// ==========================================
// VALIDATE ENVIRONMENT
// ==========================================

const result = envSchema.safeParse(process.env);

if (!result.success) {
  // Validation runs before the configured logger can be initialized.
  const bootstrap = pino({ base: null }, pino.destination({ dest: 2, sync: true }));
  bootstrap.fatal(
    { fields: result.error.issues.map((issue) => issue.path[0]) },
    "Invalid environment configuration",
  );

  process.exit(1);
}

// ==========================================
// EXPORT VALIDATED ENVIRONMENT
// ==========================================

export const env = result.data;
