
import { rateLimit } from "express-rate-limit";

import { HTTP_STATUS } from "../constants/app.constants.js";
import { ERROR_CODES } from "../constants/error.constants.js";

import { securityConfig } from "../config/security.js";
import { MongoRateLimitStore } from "../modules/rate-limit/rate-limit.store.js";
import { sendError } from "../utils/api-response.js";

import type { RequestHandler } from "express";

type RateLimitPolicy = typeof securityConfig.rateLimit.global;

export const createRateLimiter = (
  policy: RateLimitPolicy,
  identifier: string,
  message: string = "Too many requests. Try again later.",
): RequestHandler => {
  return rateLimit({
    ...policy,

    identifier,

    ...(securityConfig.environment.isProduction
      ? {
          store: new MongoRateLimitStore(identifier),
        }
      : {}),

    skipSuccessfulRequests: false,

    skipFailedRequests: false,

    passOnStoreError: false,

    // Express req.ip uses the trusted proxy configuration.
    // The standardized Forwarded header is intentionally not
    // used as an alternative client-IP source.
    validate: {
      forwardedHeader: false,
    },

    handler: (_req, res): void => {
      res.setHeader(
        "Cache-Control",
        securityConfig.headers.cacheControl,
      );

      sendError(
        res,
        HTTP_STATUS.TOO_MANY_REQUESTS,
        ERROR_CODES.TOO_MANY_REQUESTS,
        message,
      );
    },
  });
};

export const globalRateLimiter: RequestHandler = createRateLimiter(
  securityConfig.rateLimit.global,
  "global-api",
);

export const authRateLimiter: RequestHandler = createRateLimiter(
  securityConfig.rateLimit.auth,
  "authentication",
  "Too many authentication requests. Try again later.",
);

export const passwordResetRateLimiter: RequestHandler = createRateLimiter(
  securityConfig.rateLimit.passwordReset,
  "password-reset",
  "Too many password reset requests. Try again later.",
);

export const publicFormRateLimiter: RequestHandler = createRateLimiter(
  securityConfig.rateLimit.publicForm,
  "public-form",
  "Too many form submissions. Try again later.",
);

export const aiChatRateLimiter: RequestHandler = createRateLimiter(
  securityConfig.rateLimit.aiChat,
  "ai-chat",
  "Chat request limit reached. Try again later.",
);

export const mediaUploadRateLimiter: RequestHandler = createRateLimiter(
  securityConfig.rateLimit.mediaUpload,
  "media-upload",
  "Upload request limit reached. Try again later.",
);

export const webhookRateLimiter: RequestHandler = createRateLimiter(
  securityConfig.rateLimit.webhook,
  "webhook",
  "Webhook request limit reached. Try again later.",
);
