
import express from "express";
import type { Application } from "express";

import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";

import { env } from "./config/env.js";

import {
  APP_CONSTANTS,
  HTTP_STATUS,
  RATE_LIMIT_CONSTANTS,
} from "./constants/app.constants.js";

import { ERROR_CODES } from "./constants/error.constants.js";

import { sendError } from "./utils/api-response.js";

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

// ==========================================
// SECURITY HEADERS
// ==========================================

app.use(helmet());

// ==========================================
// CORS CONFIGURATION
// ==========================================

app.use(
  cors({
    origin: env.CLIENT_URL,

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
    ],
  }),
);

// ==========================================
// GLOBAL RATE LIMITER
// ==========================================

app.use(
  rateLimit({
    windowMs: RATE_LIMIT_CONSTANTS.WINDOW_MS,

    limit: RATE_LIMIT_CONSTANTS.MAX_REQUESTS,

    standardHeaders: "draft-8",

    legacyHeaders: false,

    handler: (_req, res): void => {
      res.setHeader("Cache-Control", "no-store");

      sendError(
        res,
        HTTP_STATUS.TOO_MANY_REQUESTS,
        ERROR_CODES.TOO_MANY_REQUESTS,
        "Too many requests. Try again later.",
      );
    },
  }),
);

// ==========================================
// REQUEST BODY PARSERS
// ==========================================

app.use(
  express.json({
    limit: APP_CONSTANTS.BODY_LIMIT,
  }),
);

app.use(
  express.urlencoded({
    extended: false,
    limit: APP_CONSTANTS.BODY_LIMIT,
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
