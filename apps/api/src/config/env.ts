import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import mongoose from "mongoose";
import { pino } from "pino";
import { z } from "zod";

import { DATABASE } from "../constants/database.constants.js";
import { LOG_LEVELS } from "../constants/logger.constants.js";

/* =========================================================
   ENVIRONMENT FILE LOADING
========================================================= */

const currentDirectory = dirname(fileURLToPath(import.meta.url));

if (process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test") {
  const configuredPath = process.env.DOTENV_CONFIG_PATH;

  dotenv.config({
    path: configuredPath ?? resolve(currentDirectory, "../../.env"),
    override: false,
    quiet: true,
  });
}

/* =========================================================
   HTTP ORIGIN VALIDATION
========================================================= */

const isValidHttpOrigin = (value: string): boolean => {
  try {
    const url = new URL(value);

    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      value === url.origin
    );
  } catch {
    return false;
  }
};

/* =========================================================
   BOUNDED INTEGER VALIDATION
========================================================= */

const boundedInteger = (min: number, max: number, fallback: number) =>
  z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(min).max(max))
    .default(fallback);

const timeout = boundedInteger(
  DATABASE.minTimeoutMS,
  DATABASE.maxTimeoutMS,
  DATABASE.timeoutMS,
);

type Mode = "development" | "test" | "production";

/* =========================================================
   DATABASE NAME VALIDATION
========================================================= */

function validName(name: string, mode: Mode): boolean {
  const lower = name.toLowerCase();

  if (["admin", "local", "config"].includes(lower)) {
    return false;
  }

  if (mode === "test") {
    return name === DATABASE.test;
  }

  const tags = lower.split(/[-_]/);

  if (tags.some((tag) => /^(test|testing|staging|stage|isolated)$/.test(tag))) {
    return false;
  }

  if (mode === "production") {
    return (
      lower !== DATABASE.development &&
      !tags.some((tag) => /^(dev|development|sandbox|local)$/.test(tag))
    );
  }

  return !tags.some((tag) => /^(prod|production|live)$/.test(tag));
}

/* =========================================================
   DATABASE TARGET VALIDATION
========================================================= */

// Parse MongoDB target locally without opening a connection.
function validTarget(uri: string, name: string, mode: Mode): boolean {
  const match =
    /^mongodb(?:\+srv)?:\/\/[^/?#]+(?:\/([^/?#]*))?(?:\?([^#]*))?$/.exec(uri);

  if (!match || /\s/.test(uri) || /%(?![\da-f]{2})/i.test(uri)) {
    return false;
  }

  const [, path, query] = match;

  if (path && path !== name) {
    return false;
  }

  if (mode === "test") {
    return uri === `mongodb://127.0.0.1:1/${DATABASE.test}`;
  }

  const requireTLS = mode === "production" || uri.startsWith("mongodb+srv://");

  for (const [key, value] of new URLSearchParams(query)) {
    if (/^(dbName|rejectUnauthorized|checkServerIdentity)$/i.test(key)) {
      return false;
    }

    if (/^tls(insecure|allowinvalid|disable)/i.test(key) && value !== "false") {
      return false;
    }

    if (
      /^(tls|ssl)$/i.test(key) &&
      value !== "true" &&
      (requireTLS || value !== "false")
    ) {
      return false;
    }
  }

  try {
    const options = new mongoose.mongo.MongoClient(uri).options;

    return (
      (options.hosts.length > 0 || !!options.srvHost) &&
      (!path || options.dbName === name) &&
      options.rejectUnauthorized !== false &&
      !options.checkServerIdentity &&
      (!requireTLS || options.tls !== false)
    );
  } catch {
    return false;
  }
}

/* =========================================================
   ENVIRONMENT SCHEMA
========================================================= */

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    LOG_LEVEL: z.enum(LOG_LEVELS).optional(),

    API_DOCS_ENABLED: z.enum(["true", "false"]).optional(),

    NODE_TLS_REJECT_UNAUTHORIZED: z.literal("1").optional(),

    PORT: z.coerce.number().int().min(1).max(65535).default(5000),

    CLIENT_URL: z
      .string()
      .trim()
      .default("http://localhost:3000")
      .refine(isValidHttpOrigin, {
        message: "CLIENT_URL must be a valid HTTP or HTTPS origin",
      }),

    MONGODB_URI: z.string().min(1),

    MONGODB_DB_NAME: z
      .string()
      .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/)
      .optional(),

    MONGODB_MAX_POOL_SIZE: boundedInteger(
      1,
      DATABASE.poolLimit,
      DATABASE.maxPoolSize,
    ),

    MONGODB_MIN_POOL_SIZE: boundedInteger(
      0,
      DATABASE.poolLimit,
      DATABASE.minPoolSize,
    ),

    MONGODB_SERVER_SELECTION_TIMEOUT_MS: timeout,

    MONGODB_CONNECT_TIMEOUT_MS: timeout,
  })
  .transform((data, ctx) => {
    const name =
      data.MONGODB_DB_NAME ??
      (data.NODE_ENV === "production" ? undefined : DATABASE[data.NODE_ENV]);

    if (!name || !validName(name, data.NODE_ENV)) {
      ctx.addIssue({
        code: "custom",
        path: ["MONGODB_DB_NAME"],
        message: "Missing or incompatible database name",
      });

      return z.NEVER;
    }

    if (!validTarget(data.MONGODB_URI, name, data.NODE_ENV)) {
      ctx.addIssue({
        code: "custom",
        path: ["MONGODB_URI"],
        message: "Invalid database target",
      });
    }

    if (data.MONGODB_MIN_POOL_SIZE > data.MONGODB_MAX_POOL_SIZE) {
      ctx.addIssue({
        code: "custom",
        path: ["MONGODB_MIN_POOL_SIZE"],
        message: "Minimum exceeds maximum",
      });
    }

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

    return {
      ...data,
      MONGODB_DB_NAME: name,

      API_DOCS_ENABLED:
        data.API_DOCS_ENABLED === undefined
          ? data.NODE_ENV === "development"
          : data.API_DOCS_ENABLED === "true",
    };
  });

/* =========================================================
   ENVIRONMENT INITIALIZATION
========================================================= */

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const bootstrap = pino(
    { base: null },
    pino.destination({ dest: 2, sync: true }),
  );

  bootstrap.fatal(
    {
      fields: result.error.issues.map((issue) => issue.path[0]),
    },
    "Invalid environment configuration",
  );

  process.exit(1);
}

export const env = result.data;
