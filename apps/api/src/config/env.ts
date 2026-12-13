
import "dotenv/config";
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

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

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
  });

// ==========================================
// VALIDATE ENVIRONMENT
// ==========================================

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error(
    "Invalid environment configuration:",
    result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  );

  process.exit(1);
}

// ==========================================
// EXPORT VALIDATED ENVIRONMENT
// ==========================================

export const env = result.data;
