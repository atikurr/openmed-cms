
export const SECURITY_CONSTANTS = {
  BODY_LIMIT: "100kb",

  CORS: {
    METHODS: [
      "GET",
      "HEAD",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    ALLOWED_HEADERS: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
    ],

    EXPOSED_HEADERS: [
      "X-Request-ID",
      "RateLimit",
      "RateLimit-Policy",
      "Retry-After",
    ],

    MAX_AGE_SECONDS: 600,
  },

  RATE_LIMIT: {
    GLOBAL: {
      WINDOW_MS: 15 * 60 * 1000,
      MAX_REQUESTS: 100,
    },

    AUTH: {
      WINDOW_MS: 15 * 60 * 1000,
      MAX_REQUESTS: 10,
    },

    PASSWORD_RESET: {
      WINDOW_MS: 60 * 60 * 1000,
      MAX_REQUESTS: 5,
    },

    PUBLIC_FORM: {
      WINDOW_MS: 15 * 60 * 1000,
      MAX_REQUESTS: 10,
    },

    AI_CHAT: {
      WINDOW_MS: 60 * 1000,
      MAX_REQUESTS: 20,
    },

    MEDIA_UPLOAD: {
      WINDOW_MS: 15 * 60 * 1000,
      MAX_REQUESTS: 20,
    },

    WEBHOOK: {
      WINDOW_MS: 60 * 1000,
      MAX_REQUESTS: 120,
    },
  },

  REQUEST_ID: {
    HEADER_NAME: "X-Request-ID",
  },

  HEADERS: {
    CACHE_CONTROL_NO_STORE: "no-store",

    HSTS_MAX_AGE_SECONDS: 31_536_000,
  },
} as const;
