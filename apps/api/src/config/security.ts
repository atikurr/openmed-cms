
import { env } from "./env.js";

import {
  SECURITY_CONSTANTS,
} from "../constants/security.constants.js";

// ==========================================
// ENVIRONMENT CONFIGURATION
// ==========================================

const isProduction =
  env.NODE_ENV === "production";

const isDevelopment =
  env.NODE_ENV === "development";

const isTest =
  env.NODE_ENV === "test";

// ==========================================
// RATE LIMIT POLICY FACTORY
// ==========================================

const createRateLimitPolicy = (
  windowMs: number,
  limit: number,
) => ({
  windowMs,
  limit,
  standardHeaders: "draft-8" as const,
  legacyHeaders: false,
});

// ==========================================
// CENTRALIZED SECURITY CONFIGURATION
// ==========================================

export const securityConfig = {
  environment: {
    isProduction,
    isDevelopment,
    isTest,
  },

  body: {
    limit: SECURITY_CONSTANTS.BODY_LIMIT,
    urlEncodedExtended: false,
  },

  cors: {
    allowedOrigins: [env.CLIENT_URL],

    credentials: true,

    methods: [
      ...SECURITY_CONSTANTS.CORS.METHODS,
    ],

    allowedHeaders: [
      ...SECURITY_CONSTANTS.CORS.ALLOWED_HEADERS,
    ],

    exposedHeaders: [
      ...SECURITY_CONSTANTS.CORS.EXPOSED_HEADERS,
    ],

    maxAge:
      SECURITY_CONSTANTS.CORS.MAX_AGE_SECONDS,
  },

  rateLimit: {
    global: createRateLimitPolicy(
      SECURITY_CONSTANTS.RATE_LIMIT.GLOBAL.WINDOW_MS,
      SECURITY_CONSTANTS.RATE_LIMIT.GLOBAL.MAX_REQUESTS,
    ),

    auth: createRateLimitPolicy(
      SECURITY_CONSTANTS.RATE_LIMIT.AUTH.WINDOW_MS,
      SECURITY_CONSTANTS.RATE_LIMIT.AUTH.MAX_REQUESTS,
    ),

    passwordReset: createRateLimitPolicy(
      SECURITY_CONSTANTS.RATE_LIMIT.PASSWORD_RESET.WINDOW_MS,
      SECURITY_CONSTANTS.RATE_LIMIT.PASSWORD_RESET.MAX_REQUESTS,
    ),

    publicForm: createRateLimitPolicy(
      SECURITY_CONSTANTS.RATE_LIMIT.PUBLIC_FORM.WINDOW_MS,
      SECURITY_CONSTANTS.RATE_LIMIT.PUBLIC_FORM.MAX_REQUESTS,
    ),

    aiChat: createRateLimitPolicy(
      SECURITY_CONSTANTS.RATE_LIMIT.AI_CHAT.WINDOW_MS,
      SECURITY_CONSTANTS.RATE_LIMIT.AI_CHAT.MAX_REQUESTS,
    ),

    mediaUpload: createRateLimitPolicy(
      SECURITY_CONSTANTS.RATE_LIMIT.MEDIA_UPLOAD.WINDOW_MS,
      SECURITY_CONSTANTS.RATE_LIMIT.MEDIA_UPLOAD.MAX_REQUESTS,
    ),

    webhook: createRateLimitPolicy(
      SECURITY_CONSTANTS.RATE_LIMIT.WEBHOOK.WINDOW_MS,
      SECURITY_CONSTANTS.RATE_LIMIT.WEBHOOK.MAX_REQUESTS,
    ),
  },

  requestId: {
    headerName:
      SECURITY_CONSTANTS.REQUEST_ID.HEADER_NAME,
  },

  headers: {
    cacheControl:
      SECURITY_CONSTANTS.HEADERS.CACHE_CONTROL_NO_STORE,

    hsts: {
      enabled: isProduction,

      maxAge:
        SECURITY_CONSTANTS.HEADERS.HSTS_MAX_AGE_SECONDS,

      includeSubDomains: true,

      preload: false,
    },
  },

  proxy: {
    trustProxy: false,
  },
};
