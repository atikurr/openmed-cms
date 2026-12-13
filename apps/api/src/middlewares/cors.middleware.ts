import cors from "cors";

import { HTTP_STATUS } from "../constants/app.constants.js";
import { ERROR_CODES } from "../constants/error.constants.js";

import { securityConfig } from "../config/security.js";
import { AppError } from "../errors/app.error.js";

import type { CorsOptions } from "cors";
import type { RequestHandler } from "express";

const allowedOrigins = new Set<string>(securityConfig.cors.allowedOrigins);

const corsOptions: CorsOptions = {
  origin: (origin, callback): void => {
    // Allow requests without an Origin header.
    // Authentication and authorization are
    // enforced independently of CORS.

    if (origin === undefined) {
      callback(null, false);
      return;
    }

    // Allow explicitly trusted origins.

    if (allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }

    // Reject untrusted browser origins.

    callback(
      new AppError("Origin is not allowed.", {
        statusCode: HTTP_STATUS.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        isOperational: true,
      }),
    );
  },

  credentials: securityConfig.cors.credentials,

  methods: securityConfig.cors.methods,

  allowedHeaders: securityConfig.cors.allowedHeaders,

  exposedHeaders: securityConfig.cors.exposedHeaders,

  maxAge: securityConfig.cors.maxAge,

  preflightContinue: false,

  optionsSuccessStatus: HTTP_STATUS.NO_CONTENT,
};

export const corsMiddleware: RequestHandler = cors(corsOptions);
