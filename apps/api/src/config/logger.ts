
import { METHODS } from "node:http";

import { pino, type LoggerOptions } from "pino";

import { ERROR_CODES } from "../constants/error.constants.js";
import { LOG_MESSAGES, LOG_ROUTES } from "../constants/logger.constants.js";

import { env } from "./env.js";

const codes = new Set<string>(Object.values(ERROR_CODES));

const signals = new Set([
  "SIGINT",
  "SIGTERM",
  "SERVER_ERROR",
  "STARTUP_ERROR",
]);

function serializeError(error: unknown) {
  const code = (error as NodeJS.ErrnoException | null)?.code;

  return {
    code:
      code === "EADDRINUSE" || code === "EACCES"
        ? code
        : "UNKNOWN",
  };
}

function safeFields(fields: Record<string, unknown>) {
  const {
    requestId,
    method,
    route,
    code,
    signal,
    port,
    statusCode,
    durationMs,
    isOperational,
    err,
  } = fields;

  return {
    requestId:
      typeof requestId === "string" &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(
        requestId,
      )
        ? requestId
        : undefined,

    method:
      typeof method === "string" && METHODS.includes(method)
        ? method
        : undefined,

    route:
      typeof route === "string" && LOG_ROUTES.has(route)
        ? route
        : route === "unclassified"
          ? route
          : undefined,

    code:
      typeof code === "string" && codes.has(code)
        ? code
        : undefined,

    signal:
      typeof signal === "string" && signals.has(signal)
        ? signal
        : undefined,

    port: Number.isInteger(port) ? port : undefined,

    statusCode: Number.isInteger(statusCode)
      ? statusCode
      : undefined,

    durationMs: Number.isFinite(durationMs)
      ? durationMs
      : undefined,

    isOperational:
      typeof isOperational === "boolean"
        ? isOperational
        : undefined,

    err: err instanceof Error ? err : undefined,
  };
}

// Never load pino-pretty inside Vercel production runtime.
const isVercelRuntime = process.env.VERCEL === "1";

const usePrettyTransport =
  env.NODE_ENV === "development" && !isVercelRuntime;

export const loggerOptions: LoggerOptions = {
  base: null,

  level:
    env.LOG_LEVEL ??
    (env.NODE_ENV === "test" ? "silent" : "info"),

  ...(usePrettyTransport
    ? {
        transport: {
          target: "pino-pretty",
          options: {
            singleLine: true,
            colorize: false,
          },
        },
      }
    : {}),

  redact: {
    paths: [
      "password",
      "token",
      "cookie",
      "authorization",
      "apiKey",
      "MONGODB_URI",
      "headers",
      "body",
      "query",
      "req",
      "res",
    ],
    remove: true,
  },

  serializers: {
    err: serializeError,
  },

  formatters: {
    log: safeFields,
    bindings: safeFields,
  },

  hooks: {
    logMethod(args, method) {
      const [first, second] = args;

      const fields =
        typeof first === "object" && first !== null
          ? first
          : {};

      const message =
        typeof first === "string"
          ? first
          : second;

      method.call(
        this,
        fields,
        typeof message === "string" &&
          LOG_MESSAGES.has(message)
          ? message
          : "Application event",
      );
    },
  },
};

export const logger = pino(loggerOptions);
