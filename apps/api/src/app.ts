
import { loggerMiddleware } from "./middlewares/logger.middleware.js";
import express from "express";
import type { Application } from "express";

import { securityConfig } from "./config/security.js";

import {
  APP_CONSTANTS,
} from "./constants/app.constants.js";

import {
  requestIdMiddleware,
} from "./middlewares/request-id.middleware.js";

import {
  helmetMiddleware,
} from "./middlewares/helmet.middleware.js";

import {
  corsMiddleware,
} from "./middlewares/cors.middleware.js";

import {
  globalRateLimiter,
} from "./middlewares/rate-limit.middleware.js";

import {
  contentTypeMiddleware,
} from "./middlewares/content-type.middleware.js";

import {
  notFoundMiddleware,
} from "./middlewares/not-found.middleware.js";

import {
  errorMiddleware,
} from "./middlewares/error.middleware.js";

import apiRouter from "./routes/index.js";

// ==========================================
// INITIALIZE APPLICATION
// ==========================================

const app: Application = express();

app.disable("x-powered-by");

app.set(
  "trust proxy",
  securityConfig.proxy.trustProxy,
);

// ==========================================
// REQUEST IDENTIFICATION
// ==========================================

app.use(requestIdMiddleware);
app.use(loggerMiddleware);

// ==========================================
// SECURITY HEADERS
// ==========================================

app.use(helmetMiddleware);

// ==========================================
// CORS SECURITY
// ==========================================

app.use((_req, res, next): void => {
  res.vary("Origin");
  next();
});

app.use(corsMiddleware);

// ==========================================
// GLOBAL RATE LIMITING
// ==========================================

app.use(globalRateLimiter);

// ==========================================
// CONTENT TYPE PROTECTION
// ==========================================

app.use(contentTypeMiddleware);

// ==========================================
// SECURE JSON BODY PARSER
// ==========================================

app.use(
  express.json({
    limit: securityConfig.body.limit,

    strict: true,

    inflate: false,

    type: "application/json",
  }),
);

// ==========================================
// VERSIONED API ROUTES
// ==========================================

app.use(APP_CONSTANTS.API_PREFIX, apiRouter);

// ==========================================
// NOT FOUND MIDDLEWARE
// ==========================================

app.use(notFoundMiddleware);

// ==========================================
// GLOBAL ERROR MIDDLEWARE
// ==========================================

app.use(errorMiddleware);

// ==========================================
// EXPORT APPLICATION
// ==========================================

export default app;
